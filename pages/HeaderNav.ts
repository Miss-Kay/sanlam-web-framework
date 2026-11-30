import { Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { site } from '../fixtures/siteProfile';
import { NavItem } from '../fixtures/testData';
import { firstInViewport, firstVisible } from '../utils/selfHealing';

/**
 * The site header: the product pillar tablist, its flyouts, the Claim / Help
 * shortcuts, and the mobile drawer.
 *
 * Rewritten for Sanlam's November 2026 header redesign (`outline-mega-nav`).
 * See headerPillars in fixtures/testData.ts for what changed and why it
 * matters. The short version, as it bears on the locators below:
 *
 * 1. PILLARS ARE TABS. `getByRole('tab', { name })` — a real role, so no
 *    hashed classes and no `<h6>` text matching.
 *
 * 2. FLYOUT ITEMS ARE `role="menuitem"` DIVS WITH NO HREF. There is nothing
 *    to read a destination from. The only way to know where an item goes is
 *    to click it and see where the browser lands, so that is what
 *    followItem() does.
 *
 * 3. BOTH COPIES OF THE NAV ARE STILL IN THE DOM. The desktop bar and the
 *    drawer each carry a "Money", an "Insure"… so every lookup is scoped
 *    (bar, flyout or drawer) and resolved to the copy a customer can see.
 */
export class HeaderNav extends BasePage {
  /** The product pillar tablist: Money / Insure / Invest / Plan / Rewards. */
  get pillarBar(): Locator {
    return this.page.locator(site.header.pillarNav).first();
  }

  /** A pillar's tab in the desktop bar. */
  pillarTab(label: string): Locator {
    return this.pillarBar.getByRole('tab', { name: label, exact: true });
  }

  /** Every row in the flyout that is open right now, by its visible label. */
  async openFlyoutItems(): Promise<string[]> {
    const rows = this.page.locator(site.header.flyout).getByRole('menuitem');
    const labels: string[] = [];
    for (const row of await rows.all()) {
      if (await row.isVisible().catch(() => false)) {
        labels.push((await row.innerText()).trim().replace(/\s+/g, ' '));
      }
    }
    return labels;
  }

  /**
   * Open a pillar's flyout with a real pointer click. Returns false if no
   * flyout appeared.
   *
   * The click asserts its own effect and repeats if it had none. The header
   * is in the served HTML, so the tab passes every actionability check
   * before the app has hydrated, and a click in that window does nothing —
   * the group's "a tap before hydration is silently swallowed" rule.
   * Re-clicking is safe: each attempt first checks whether the flyout is
   * already showing this pillar's rows.
   */
  async openPillarWithPointer(label: string, expectFirstItem: string): Promise<boolean> {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      if (await this.flyoutShows(expectFirstItem, 0)) return true;
      await this.pillarTab(label).click();
      if (await this.flyoutShows(expectFirstItem, 2500)) {
        if (attempt > 1) console.warn(`[NAV] "${label}" needed ${attempt} clicks — header not hydrated yet`);
        return true;
      }
    }
    return false;
  }

  /**
   * Open a pillar's flyout from the KEYBOARD: focus the tab and press Enter,
   * then Space if Enter did nothing. Returns false if neither opened it.
   *
   * This is the assertion the old header failed. Three of its eight pillars
   * could be focused but not opened from the keyboard; the redesign's tabs
   * can be, and this keeps it that way.
   */
  async openPillarWithKeyboard(label: string, expectFirstItem: string): Promise<boolean> {
    const tab = this.pillarTab(label);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await tab.focus();
      for (const key of ['Enter', ' ']) {
        await this.page.keyboard.press(key);
        if (await this.flyoutShows(expectFirstItem, 2500)) return true;
      }
    }
    return false;
  }

  /** Close whatever flyout is open, so the next pillar starts clean. */
  async closeFlyout(): Promise<void> {
    await this.page.keyboard.press('Escape');
    await this.page.mouse.move(5, (this.page.viewportSize()?.height ?? 800) - 5);
  }

  /**
   * Click a flyout item and report where the customer ended up.
   *
   * Same-site items navigate the current tab. The four that point at other
   * Sanlam sites (Unit trusts, Sanlam Investments, Glacier, Sanlam Private
   * Wealth) open a NEW TAB, and asserting on the original page would test
   * the page we were already on — the group rule about target="_blank",
   * applying here to script-driven navigation. So the new tab is caught and
   * closed, and its URL is what is reported.
   */
  async followItem(item: NavItem): Promise<string> {
    const row = await firstVisible(
      this.page,
      this.page.locator(site.header.flyout).getByRole('menuitem', { name: item.label, exact: true }),
      5000,
    );
    if (!row) throw new Error(`"${item.label}" is not a visible item in the open flyout`);

    if (item.newTab) {
      const [tab] = await Promise.all([
        this.page.context().waitForEvent('page', { timeout: 30_000 }),
        row.click(),
      ]);
      const url = tab.url();
      await tab.close();
      return url;
    }

    const before = this.page.url();
    await row.click();
    await this.page.waitForURL(url => url.href !== before, { timeout: 20_000, waitUntil: 'commit' });
    return this.page.url();
  }

  /** One of the plain buttons at the right of the bar (Claim, Help). */
  async shortcut(label: string): Promise<Locator | null> {
    return firstVisible(
      this.page,
      this.page.locator('header').getByRole('button', { name: label, exact: true }),
      5000,
    );
  }

  /**
   * Click a shortcut and report where it landed, or null if it is missing.
   *
   * Clicks until the URL moves, for the hydration reason on
   * openPillarWithPointer(): these buttons are first on the page to look
   * ready and the likeliest to be clicked before they are wired up.
   */
  async followShortcut(label: string): Promise<string | null> {
    const button = await this.shortcut(label);
    if (!button) return null;
    const before = this.page.url();
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await button.click();
      const moved = await this.page
        .waitForURL(url => url.href !== before, { timeout: 5000, waitUntil: 'commit' })
        .then(() => true, () => false);
      if (moved) {
        if (attempt > 1) console.warn(`[NAV] "${label}" needed ${attempt} clicks — header not hydrated yet`);
        return this.page.url();
      }
    }
    throw new Error(`clicking "${label}" four times never left ${before}`);
  }

  /**
   * True once the open flyout shows this item, waiting up to `timeout`.
   *
   * Use this, not a single openFlyoutItems() snapshot, to decide whether an
   * item is MISSING. The flyout fills its columns over a few hundred ms, and
   * a snapshot taken as the first column appears reported Plan's third
   * column (Credit score, Financial advice, Tools and calculators) as gone
   * on 29 November 2026 while the same run clicked all three successfully.
   * "Never believe a zero you did not wait for."
   */
  async flyoutShows(itemLabel: string, timeout: number): Promise<boolean> {
    const row = this.page
      .locator(site.header.flyout)
      .getByRole('menuitem', { name: itemLabel, exact: true });
    return (await firstVisible(this.page, row, timeout)) !== null;
  }

  // ---------------------------------------------------------------- mobile

  /**
   * The hamburger. Since the redesign it is a real `<button>` with an
   * aria-label — the old one was a `<label>` over a display:none checkbox
   * that no key could reach.
   */
  get mobileMenuToggle(): Locator {
    return this.page.locator(site.header.mobileMenuToggle);
  }

  /** The drawer the toggle opens: `role="dialog"` labelled "Drawer". */
  get mobileDrawer(): Locator {
    return this.page.locator(site.header.mobileNav);
  }

  /**
   * Tap the hamburger and return the drawer once it is actually on screen.
   *
   * firstInViewport, not firstVisible — an off-canvas drawer can report
   * visible while it is translated out of view. And the tap repeats until
   * it has an effect, for the hydration reason given on
   * openPillarWithPointer().
   */
  async openMobileMenu(): Promise<Locator> {
    const toggle = await firstVisible(this.page, this.mobileMenuToggle, 10_000);
    if (!toggle) throw new Error('the mobile menu toggle is not visible at this breakpoint');

    const ATTEMPTS = 4;
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      const already = await firstInViewport(this.page, this.mobileDrawer, 0);
      if (already) return already;

      await toggle.click();
      const drawer = await firstInViewport(this.page, this.mobileDrawer, 3000);
      if (drawer) {
        if (attempt > 1) console.warn(`[NAV] the hamburger needed ${attempt} taps — header not hydrated yet`);
        return drawer;
      }
    }
    throw new Error(`the mobile drawer did not come on screen after ${ATTEMPTS} taps of the hamburger`);
  }

  /**
   * Open the drawer from the KEYBOARD: focus the hamburger and press Enter.
   * Returns the drawer, or null if it never came on screen.
   *
   * The old header's hamburger failed exactly this; the redesign's passes.
   * Kept as a regression guard rather than a quarantined defect.
   */
  async openMobileMenuWithKeyboard(): Promise<Locator | null> {
    const toggle = await firstVisible(this.page, this.mobileMenuToggle, 10_000);
    if (!toggle) return null;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await toggle.focus();
      await this.page.keyboard.press('Enter');
      const drawer = await firstInViewport(this.page, this.mobileDrawer, 3000);
      if (drawer) return drawer;
    }
    return null;
  }

  /** A row in the open drawer, or null if it is not on screen. */
  async drawerPillar(label: string): Promise<Locator | null> {
    const rows = this.mobileDrawer.getByRole('menuitem', { name: label, exact: true });
    return firstInViewport(this.page, rows, 10_000);
  }
}

/** True when a landed URL is the item's destination, ignoring query and hash. */
export function landedOn(url: string, destination: string, base: string): boolean {
  const want = new URL(destination, base);
  const got = new URL(url);
  const trim = (p: string) => p.replace(/\/+$/, '') || '/';
  return got.host === want.host && trim(got.pathname) === trim(want.pathname);
}
