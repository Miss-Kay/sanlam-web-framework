import { expect, test } from '@playwright/test';
import { HeaderNav, landedOn } from '../pages/HeaderNav';
import { site } from '../fixtures/siteProfile';
import { headerPillars, headerShortcuts } from '../fixtures/testData';

/**
 * HEADER NAV REACHABILITY — Sanlam Online
 *
 * Since Sanlam's November 2026 header redesign this spec carries more weight
 * than the link check does for the nav. Every flyout item is now a
 * `role="menuitem"` div with no href, so the link check — which only ever
 * sees `a[href]` — cannot see a single product journey in the header. The
 * destinations are recorded in fixtures/testData.ts; this spec proves a
 * customer can still reach each one, by pointer and by keyboard.
 *
 * Three checks per pillar, kept apart so a failure names the broken thing:
 *   - it opens on click and lists the items the table expects
 *   - it opens from the keyboard (the old header's accessibility defect)
 *   - every item lands where the table says
 */
test.describe(`${site.name} — header navigation`, () => {
  test.beforeEach(async ({ page }) => {
    const header = new HeaderNav(page);
    await header.open(site.entryPath);
    test.skip(
      await header.isBotBlocked(),
      `${site.name} served a bot interstitial to this runner IP — skipping (not a code failure)`,
    );
    await expect(header.pillarBar).toBeVisible({ timeout: 30_000 });
  });

  for (const pillar of headerPillars) {
    const expected = pillar.items.map(item => item.label);

    test(`"${pillar.label}" opens and lists its ${expected.length} items @nav @smoke`, async ({ page }) => {
      const header = new HeaderNav(page);

      expect(
        await header.openPillarWithPointer(pillar.label, expected[0]),
        `clicking the "${pillar.label}" pillar did not open its flyout`,
      ).toBe(true);

      // Each expected item is WAITED for, not read off one snapshot: the
      // flyout fills column by column. See HeaderNav.flyoutShows().
      const missing: string[] = [];
      for (const label of expected) {
        if (!(await header.flyoutShows(label, 5000))) missing.push(label);
      }
      // Extras are informational, so a snapshot is fine once the expected
      // items have all appeared.
      const shown = await header.openFlyoutItems();
      const extra = shown.filter(label => !expected.includes(label));
      if (extra.length > 0) {
        // Reported, never failed: a new product in the menu is not a defect,
        // but the table should learn about it so its destination is checked.
        console.info(`[NAV] "${pillar.label}" has item(s) not in testData: ${extra.join(', ')}`);
      }
      expect(
        missing,
        `"${pillar.label}" no longer offers: ${missing.join(', ')} — those journeys are gone from the header`,
      ).toEqual([]);
    });

    test(`"${pillar.label}" opens from the keyboard @nav`, async ({ page }) => {
      const header = new HeaderNav(page);
      expect(
        await header.openPillarWithKeyboard(pillar.label, expected[0]),
        `"${pillar.label}" can be focused but Enter and Space do not open it — keyboard users `
          + 'have lost this pillar. (The pre-November-2026 header had exactly this defect on '
          + 'three pillars; this is the guard that it does not come back.)',
      ).toBe(true);
    });

    test(`every "${pillar.label}" item reaches its destination @nav`, async ({ page }) => {
      // One navigation per item, each from a fresh home page.
      test.setTimeout(pillar.items.length * 30_000 + 60_000);
      const header = new HeaderNav(page);
      const wrong: string[] = [];

      for (const item of pillar.items) {
        await test.step(`${pillar.label} → ${item.label}`, async () => {
          if (new URL(page.url()).pathname !== site.entryPath) await header.open(site.entryPath);
          const opened = await header.openPillarWithPointer(pillar.label, item.label);
          if (!opened) {
            wrong.push(`"${item.label}": the flyout did not open or no longer lists it`);
            return;
          }
          const landed = await header.followItem(item);
          if (!landedOn(landed, item.destination, page.url())) {
            wrong.push(`"${item.label}": expected ${item.destination}, landed on ${landed}`);
          } else {
            console.info(`[NAV] ${pillar.label} → ${item.label} → ${landed}`);
          }
        });
      }

      expect(wrong, `${wrong.length} "${pillar.label}" item(s) went wrong:\n  - ${wrong.join('\n  - ')}`)
        .toEqual([]);
    });
  }

  for (const shortcut of headerShortcuts) {
    test(`"${shortcut.label}" goes to ${shortcut.destination} @nav @smoke`, async ({ page }) => {
      const header = new HeaderNav(page);
      const landed = await header.followShortcut(shortcut.label);
      expect(landed, `the "${shortcut.label}" button is not in the header`).not.toBeNull();
      expect(
        landedOn(landed!, shortcut.destination, page.url()),
        `"${shortcut.label}" landed on ${landed}, expected ${shortcut.destination}`,
      ).toBe(true);
    });
  }
});
