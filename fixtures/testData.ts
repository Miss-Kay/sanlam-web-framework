/** Typed test data — single source of truth, easy to extend to data-driven runs. */

export interface ScanTarget {
  /** Human label, used in step titles and the report. */
  label: string;
  /** Path to scan, relative to the site profile's base URL. */
  path: string;
  /** Committed link snapshot for this page, a filename inside fixtures/. */
  baseline: string;
  /**
   * Floor for "the page rendered at all".
   *
   * Deliberately loose. This is not an assertion about the page's content —
   * the baseline snapshot is what holds that precisely. It exists only to
   * catch the case where the scan ran against an error page or an unhydrated
   * shell, which would otherwise report every link on the page as missing
   * and read like a catastrophic regression.
   */
  minLinks: number;
}

/**
 * The pages the link check covers.
 *
 * The home page plus five section landing pages a personal customer starts
 * from. They were chosen when each was a pillar in the old header; since the
 * November 2026 redesign they are reached through the flyouts instead (see
 * headerPillars), but every one is still live and still a top-of-funnel page.
 *
 * They share a footer, so their link sets overlap. (The old header's
 * mega-menu was 250+ anchors on every page; the new one has no anchors at
 * all, which is why the per-page counts dropped — see headerPillars.) The
 * spec therefore collects per page but resolves the UNION once, so a link in
 * the shared nav is fetched a single time no matter how many pages carry it.
 * Checking per page instead would multiply every third-party request by six
 * and make a link check look like a small denial-of-service attempt.
 */
// Floors re-measured 28 November 2026 after the header redesign: every
// page now collects 54–64 anchors (it was 80–350), because the new mega-menu
// has none — its items are role="menuitem" divs (see headerPillars). 40 sits
// under all six with room for footer churn and still catches a blank shell.
export const scanTargets: ScanTarget[] = [
  { label: 'Home',    path: '/',                          baseline: 'home-links.baseline.json',    minLinks: 40 },
  { label: 'Insure',  path: '/personal/insurance',        baseline: 'insure-links.baseline.json',  minLinks: 40 },
  { label: 'Retire',  path: '/personal/retirement',       baseline: 'retire-links.baseline.json',  minLinks: 40 },
  { label: 'Plan',    path: '/financialplanning',         baseline: 'plan-links.baseline.json',    minLinks: 40 },
  { label: 'Credit',  path: '/personal/credit-solutions', baseline: 'credit-links.baseline.json',  minLinks: 40 },
  { label: 'Help',    path: '/help',                      baseline: 'help-links.baseline.json',    minLinks: 40 },
];

/**
 * One entry in a pillar's flyout.
 *
 * `destination` is a PATH for an item that stays on sanlamonline.co.za and
 * navigates the current tab, and an absolute URL for one that opens another
 * Sanlam site in a new tab (`newTab: true`).
 */
export interface NavItem {
  label: string;
  destination: string;
  newTab?: boolean;
}

export interface NavPillar {
  label: string;
  items: NavItem[];
}

/**
 * The header's product pillars and every item in their flyouts, as measured
 * on the live site on 28 November 2026 by clicking each item with a real
 * pointer and recording where it landed.
 *
 * THIS TABLE WAS REWRITTEN FOR SANLAM'S NOVEMBER 2026 HEADER REDESIGN. The
 * old `sd-header-site` bar — Insure / Retire / Invest / Plan / Credit /
 * Wealth / Rewards / Help, five of them anchors and three bare `<h6>`s that
 * only a mouse could open — is gone. The new `outline-mega-nav` header is
 * built quite differently, and the differences decide how it is tested:
 *
 *  - The pillars are Money / Insure / Invest / Plan / Rewards, and they are
 *    a Radix tablist: real `role="tab"` buttons with roving focus. They open
 *    with Enter as well as with a click. The old "focusable but not
 *    operable" accessibility defect went away with the old header, and the
 *    @known-defect test that quarantined it was retired with it.
 *
 *  - Retire, Credit and Wealth are no longer pillars. Their destinations
 *    moved INTO the flyouts (Retirement annuity, Credit solutions, Sanlam
 *    Private Wealth…). Claim and Help became plain buttons at the right of
 *    the bar — see headerShortcuts.
 *
 *  - Every flyout item is a `<div role="menuitem">` that navigates with
 *    script. NONE of them is an anchor and none has an href. That is the
 *    single most important fact about this header for this suite: the link
 *    check only ever sees `a[href]`, so the entire product nav is now
 *    invisible to it. The home page went from 80+ anchors to under 60 for
 *    exactly that reason. This table, and the nav-reachability spec that
 *    walks it, are what cover those journeys now.
 *
 * Items appear under more than one pillar on purpose (Two-pot under Invest
 * and Plan, Credit score under Money and Plan); each copy is a separate
 * control and each is checked.
 */
export const headerPillars: NavPillar[] = [
  {
    label: 'Money',
    items: [
      { label: 'GoTyme Bank accounts',     destination: '/money/bank-accounts' },
      { label: 'Personal loan',            destination: '/personal/credit-solutions/personal-loans' },
      { label: 'Home loan',                destination: '/personal/credit-solutions/home-loans' },
      { label: 'Credit solutions',         destination: '/personal/credit-solutions' },
      { label: 'Credit score',             destination: '/personal/credit-solutions/credit-profile' },
      { label: 'Find a financial adviser', destination: '/personal/get-advice' },
    ],
  },
  {
    label: 'Insure',
    items: [
      { label: 'Life cover',        destination: '/personal/insurance/life-insurance' },
      { label: 'Funeral cover',     destination: '/personal/insurance/funeral-plans' },
      { label: 'Disability cover',  destination: '/personal/insurance/disability-cover' },
      { label: 'Cancer cover',      destination: '/personal/insurance/cancer-protection' },
      { label: 'Severe illness',    destination: '/personal/insurance/severe-illness' },
      { label: 'Medical aid',       destination: '/personal/health-solutions' },
      { label: 'Gap cover',         destination: '/personal/health-solutions/gap-cover' },
      { label: 'Primary Care',      destination: '/personal/health-solutions/retail-primary-care' },
      { label: 'Income protection', destination: '/personal/insurance/income-protection' },
    ],
  },
  {
    label: 'Invest',
    items: [
      { label: 'Tax-free investments',         destination: '/personal/investment/tax-free-savings' },
      { label: 'Unit trusts',                  destination: 'https://www.sanlaminvestments.co.za/individual-investor/unit-vs-tax-free', newTab: true },
      { label: 'Daily prices and fund values', destination: '/investment/daily-prices-and-fund-values' },
      { label: 'Fund fact sheets',             destination: '/factsheetcentre/location' },
      { label: 'Retirement annuity',           destination: '/personal/retirement/retirement-annuity' },
      { label: 'Preservation fund',            destination: '/personal/retirement/retirement-preservation' },
      { label: 'Retirement income',            destination: '/personal/retirement/preparing-to-retire' },
      { label: 'Corporate benefits',           destination: '/corporate/member' },
      { label: 'Two-pot',                      destination: '/retirement/two-pot-retirement' },
      { label: 'Sanlam Investments',           destination: 'https://www.sanlaminvestments.co.za/individual-investors', newTab: true },
      { label: 'Glacier',                      destination: 'https://www.glacieronline.co.za/', newTab: true },
      { label: 'Sanlam Private Wealth',        destination: 'https://sanlamprivatewealth.sanlam.com/', newTab: true },
    ],
  },
  {
    label: 'Plan',
    items: [
      { label: 'Wills',                 destination: '/financialplanning/wills-trusts-estates/wills' },
      { label: 'Trusts',                destination: '/financialplanning/wills-trusts-estates/trusts' },
      { label: 'Estates',               destination: '/financialplanning/wills-trusts-estates/estate-administration' },
      { label: 'Saving for retirement', destination: '/personal/retirement/saving-for-retirement' },
      { label: 'Preparing to retire',   destination: '/personal/retirement/preparing-to-retire' },
      { label: 'Two-pot',               destination: '/retirement/two-pot-retirement' },
      { label: 'Education savings',     destination: '/investment/education-planning' },
      { label: 'Financial check',       destination: '/financial-check/landing' },
      { label: 'Credit score',          destination: '/personal/credit-solutions/credit-profile' },
      { label: 'Financial advice',      destination: '/personal/get-advice' },
      { label: 'Tools and calculators', destination: '/personal/tools-and-calculators' },
    ],
  },
  {
    label: 'Rewards',
    items: [
      { label: 'Wealth Bonus',   destination: '/personal/insurance/wealth-bonus' },
      { label: 'Sanlam Reality', destination: '/personal/sanlam-reality-programme' },
    ],
  },
];

/** The two plain buttons at the right of the bar, beside "Log in". */
export const headerShortcuts: NavItem[] = [
  { label: 'Claim', destination: '/help/claims' },
  { label: 'Help',  destination: '/help' },
];

/**
 * Known-broken links, quarantined so the suite still fails on NEW breakage.
 *
 * A permanently red pipeline hides the next regression, so a defect that is
 * already reported and still live is listed here with the date it was found
 * and re-reported in the run's attachments rather than failing it.
 *
 * Re-check them on demand with: npm run test:links
 */
export const knownBrokenLinks: { url: RegExp; found: string; note: string }[] = [
  {
    url: /sanlamonline\.co\.za\/servicing-withdrawals$/i,
    found: '2026-09-10',
    note:
      'The promotional bar above the header — "Need a partial cash withdrawal? '
      + 'Request it directly through Sanlam Online." — 404s. Confirmed outside '
      + 'Playwright with a plain browser-shaped request, so it is the page '
      + 'that is gone, not the checker being refused. '
      + 'Home page only: checked from three fresh browser contexts, the bar '
      + 'renders on / and on neither /help nor /personal/insurance, so this '
      + 'is not a once-per-session banner that the scan order hid. '
      + 'Two things make it easy to miss. It is injected client-side after '
      + 'hydration and is NOT in the served HTML, so an HTML-only crawler '
      + 'cannot see it at all. And closing the bar deletes the anchor and '
      + 'persists that across reloads — see BasePage.dismissPromoBar(). '
      + 'The href is authored RELATIVE with no leading slash — '
      + 'href="servicing-withdrawals" — so it only resolves to '
      + '/servicing-withdrawals because the bar happens to be on the root '
      + 'page. Put the same component on /personal/insurance and it would '
      + 'point at /personal/servicing-withdrawals instead: a second, '
      + 'different 404. Worth fixing as an absolute path even after the '
      + 'destination page exists.',
  },
  {
    url: /sanlamonline\.co\.za\/021%20916%201500$/i,
    found: '2026-09-10',
    note:
      'A phone number authored as a bare href — <a href="021 916 1500"> with '
      + 'no tel: scheme — so the browser resolves it as a site-relative path '
      + 'and it 404s. On /help and /help/contact-us. Clicking the switchboard '
      + 'number on the contact page lands the customer on an error page.',
  },
  {
    url: /sanlamonline\.co\.za\/0860%20726%20526$/i,
    found: '2026-09-10',
    note:
      'The same defect as the 021 number above, on the same two pages: '
      + '<a href="0860 726 526"> with no tel: scheme. Worth noting that the '
      + 'SAME number is authored correctly elsewhere on the page as a '
      + 'tel: link and as a wa.me link, so this is one component out of step '
      + 'rather than a site-wide convention.',
  },
];
