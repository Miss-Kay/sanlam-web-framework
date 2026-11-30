import { expect, test } from '@playwright/test';
import { HeaderNav } from '../pages/HeaderNav';
import { site } from '../fixtures/siteProfile';
import { headerPillars, headerShortcuts } from '../fixtures/testData';

/**
 * MOBILE MENU REACHABILITY — Sanlam Online
 *
 * At the phone breakpoint the whole product nav collapses behind one
 * hamburger, so on mobile it is the only door to the site's navigation.
 *
 * Rewritten for the November 2026 header redesign. Two tests in the old
 * version of this spec were @known-defect characterisations, asserted
 * INVERTED so they would fail once Sanlam fixed the defect — and the
 * redesign fixed both, which is how the scheduled run on 28 November
 * announced it:
 *
 *   - "the hamburger is still not keyboard operable": it was a `<label>`
 *     over a display:none checkbox. It is now a real `<button>` with an
 *     aria-label, and Enter opens the drawer. Converted below into a
 *     positive regression guard.
 *   - "the header does not duplicate the ids of its own controls": the
 *     duplicated `menu-toggle` / `right-drawer-toggle` ids went with the
 *     checkbox hack. Retired — there are no such controls left to check.
 */
test.describe(`${site.name} — mobile menu`, () => {
  test.beforeEach(async ({ page }) => {
    const header = new HeaderNav(page);
    await header.open(site.entryPath);
    test.skip(
      await header.isBotBlocked(),
      `${site.name} served a bot interstitial to this runner IP — skipping (not a code failure)`,
    );
  });

  /**
   * Tapping the hamburger opens the drawer, and the drawer really is on
   * screen — toBeInViewport, not toBeVisible, because an off-canvas drawer
   * can be "visible" while translated out of view.
   */
  test('the hamburger opens the navigation drawer @nav @smoke', async ({ page }) => {
    const header = new HeaderNav(page);
    const drawer = await header.openMobileMenu();
    await expect(drawer).toBeInViewport({ timeout: 10_000 });
  });

  /** Every pillar, plus Claim and Help, is a row in the open drawer. */
  test('every product pillar is listed in the drawer @nav @smoke', async ({ page }) => {
    const header = new HeaderNav(page);
    await header.openMobileMenu();

    // Collected and asserted once, so the report names every missing row.
    const missing: string[] = [];
    for (const label of [...headerPillars, ...headerShortcuts].map(entry => entry.label)) {
      if (!(await header.drawerPillar(label))) missing.push(label);
    }

    expect(
      missing,
      `${missing.length} row(s) are not on screen in the mobile drawer — on a phone `
        + `those have no entry point at all: ${missing.join(', ')}`,
    ).toEqual([]);
  });

  /**
   * REGRESSION GUARD — formerly a quarantined defect.
   *
   * Focus the hamburger and press Enter: the drawer must come on screen.
   * Before the redesign no key could open this menu at all, and on a phone
   * it is the only route to every product. Now that it works, this keeps it
   * working.
   */
  test('the hamburger opens from the keyboard @nav', async ({ page }) => {
    const header = new HeaderNav(page);
    const drawer = await header.openMobileMenuWithKeyboard();
    expect(
      drawer,
      'focusing the hamburger and pressing Enter did not open the drawer — keyboard users '
        + 'have lost the whole mobile nav again (the pre-November-2026 header had this defect)',
    ).not.toBeNull();
  });
});
