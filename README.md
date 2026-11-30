# Sanlam Online — web automation framework

Playwright + TypeScript link-integrity and navigation-reachability suite for
[sanlamonline.co.za](https://www.sanlamonline.co.za), the Sanlam South Africa
public marketing site.

Fifth of the frameworks in the Misskay Automation Group and built on the same
architecture: a single site profile, page objects over a shared `BasePage`,
self-healing locators, and CI publishing reports to S3 over OIDC.

## What it checks

| Suite | Project | What it proves |
|---|---|---|
| `tests/link-integrity.spec.ts` | chromium | Every link on the six main entry pages resolves, and none has gone missing since the committed baseline |
| `tests/nav-reachability.spec.ts` | chromium | The desktop pillar bar points where it should, and the three pillars that are not links behave as recorded |
| `tests/mobile-menu.spec.ts` | mobile | The hamburger opens the drawer, every pillar is in it, and the toggle's known defects are still the known defects |

**The suite is read-only.** It never signs in, never enters personal data and
never submits a quote or an application. Two mechanisms enforce that rather
than leaving it to good intentions:

- `excludedHosts` — `login.sanlamonline.co.za`, the Azure AD B2C tenant. Every
  "Login" control lands there with a PKCE challenge in the query string, so a
  request would open a real authorisation transaction.
- `excludedPaths` — `/auth`, `/servicing`, `/logout`, `/reset-password`,
  `/_next`. Sanlam serves its authenticated servicing area from the **same
  host** as the marketing site, so excluding hosts alone would not be enough.
  Every path listed is also `Disallow`-ed in the site's own robots.txt.

## Running it

```bash
npm ci && npx playwright install --with-deps chromium && npm test
```

| Command | Does |
|---|---|
| `npm test` | Everything, both projects |
| `npm run test:links` | Link integrity only |
| `npm run test:nav` | Desktop nav only |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run report` | Open the last HTML report |
| `npm run baseline:update` | Re-capture the six link snapshots |

`BASE_URL` overrides the site profile's URL if the suite ever needs to run
against a staging environment.

## Live findings

Three broken links and three accessibility defects, all confirmed on
2026-09-10 and all **quarantined rather than left failing** — the group's
rule is that a permanently red pipeline hides the next regression. They are
re-reported in the run's attachments on every run, and anything NEW still
fails the suite.

### Broken links (`fixtures/testData.ts` → `knownBrokenLinks`)

| Link | Where | Why it broke |
|---|---|---|
| `/servicing-withdrawals` | Promo bar, home page | The "Need a partial cash withdrawal?" banner points at a page that 404s |
| `/021%20916%201500` | `/help`, `/help/contact-us` | `<a href="021 916 1500">` — a phone number with no `tel:` scheme, so it resolves as a path |
| `/0860%20726%20526` | `/help`, `/help/contact-us` | Same defect. The same number is authored correctly elsewhere on the page as both `tel:` and `wa.me` |

The promo-bar one is worth a second look for two reasons. Its href is
authored **relative with no leading slash** (`href="servicing-withdrawals"`),
so it only resolves to `/servicing-withdrawals` because the bar happens to sit
on the root page — the same component on `/personal/insurance` would point at
`/personal/servicing-withdrawals` instead. And the bar is injected
client-side, so it is not in the served HTML at all: an HTML-only crawler
cannot see this link, let alone that it is dead.

### Accessibility defects — fixed by Sanlam's November 2026 header redesign

The old header carried three defects this suite quarantined as
`@known-defect`, asserted **inverted** so they would fail the day Sanlam fixed
them. Sanlam replaced the whole header in late November 2026, and the
scheduled run on 28 November duly went red to say so:

- **Invest, Wealth and Rewards were bare `<h6>`s** — tab stops that Enter and
  Space could not open, while a mouse hover could. The new pillars (Money /
  Insure / Invest / Plan / Rewards) are a real `role="tablist"` and open from
  the keyboard.
- **The mobile hamburger could not be operated by keyboard at all** — a
  `<label>` over a `display: none` checkbox. It is now a `<button>` with an
  aria-label, and Enter opens the drawer.
- **Duplicate element ids** (`menu-toggle`, `right-drawer-toggle`) went with
  the checkbox hack.

The first two are now **positive regression guards** (`@nav`): every pillar
must open from the keyboard, and so must the hamburger. The third was
retired, as there are no such controls left to check.

### What the redesign made worse for this suite

Every item in the new flyouts is a `<div role="menuitem">` that navigates by
script, with **no href**. The link check only sees `a[href]`, so it can no
longer see any product journey in the header; each page dropped from
80–350 collected anchors to about 55. `tests/nav-reachability.spec.ts` now
covers those journeys instead. It clicks every flyout item and asserts the
destination recorded in `fixtures/testData.ts` → `headerPillars`. Unlike an
anchor, a script-driven menu item cannot be middle-clicked into a new tab or
discovered by a crawler. That is worth raising with Sanlam, though this
suite does not fail on it.

## Things about this site that will bite you

Every one of these cost a debugging session. They are commented at the place
in the code that deals with them; this is the index.

- **Class names carry a build hash** (the `sd-*` library; the new
  `outline-*` header components do not). `sd-header-site-31e5M9p1fn` was stable
  for one deployment and gone the next, and there is more than one hash
  namespace (`31e5…` for the header, `91a4…` for the button library). Some
  components are styled-components with no readable prefix at all
  (`sc-gsTDHW cReWEw`). Never write a full class name — use `cls()` in the
  site profile, which matches the prefix. See `fixtures/siteProfile.ts`.
- **Every nav link is rendered twice.** The desktop bar and the mobile drawer
  are both in the DOM at every breakpoint, with the unused copy at zero
  height rather than unmounted. `.first()` is a coin flip that lands on the
  invisible copy often enough to matter — and when it does, `.focus()` and
  `.click()` wait out their full timeout on a page that is working. Use
  `firstVisible()`. See `utils/selfHealing.ts`.
- **The drawer is moved off-screen, not unmounted.** So every row in it
  reports as visible whether the menu is open or shut, and `isVisible()`
  cannot tell you what the customer can see. Position is the only honest
  signal — use `firstInViewport()` or `toBeInViewport()`.
- **The first tap on the hamburger is usually swallowed.** The header is in
  the served HTML, so it passes every actionability check long before the app
  hydrates, and a tap in that window silently does nothing. `openMobileMenu()`
  taps, checks, and taps again rather than trusting the first one. This is the
  group's "never believe something you did not wait for" rule wearing a
  different hat, and it has the usual tell: passes locally, fails in CI.
- **Never dismiss the notification bar before a link scan.** Closing it
  deletes an anchor, the dismissal persists across reloads, and the link it
  removes is currently a live 404 — which would vanish from the report
  silently, because a link that is never collected is never reported as
  broken. `LinkScanPage` opts out via `dismissesPromoBar`. See
  `pages/BasePage.ts`.
- **The site 403s CI runners.** A CloudFront WAF answers GitHub-hosted
  runners with `403 … Request blocked` (they egress from Azure IP space in the
  US; measured from Boydton, Virginia) while serving a South African address
  the real page. `isBotBlocked()` catches it on the `request blocked` string
  and the suite skips — correct, because a WAF refusing a runner is not a
  defect in the site, and without the skip the link checker would resolve
  every internal link against a 403 and report the whole site as broken. See
  "Running it in CI" below for why that still fails the job.
- **There is no consent banner.** Checked, not assumed: the page sets
  analytics cookies and loads Segment, MoEngage, TikTok, Meta, LinkedIn and
  Crazy Egg on first paint with nothing to dismiss and no shadow root
  anywhere. `BasePage.dismissConsentBanner()` returns immediately when the
  profile names no banner, because a speculative `waitFor` against a selector
  that will never match burns its timeout on every one of the six page opens.

## Why the link check is shaped the way it is

**Collect six times, resolve once.** The six pages share a header and footer,
and the mega-menu alone is over 250 anchors rendered into every template.
Checking per page would fetch the same third-party host six times and make a
link check look like a small denial-of-service attempt. The spec unions the
link sets and resolves each unique URL exactly once, carrying the list of
pages each link appeared on into the report.

**Only fail on links that are provably broken.** The site links out to two
dozen hosts it does not control — sibling Sanlam businesses across seven
countries, plus Google, YouTube, X, Facebook, LinkedIn, Instagram and TikTok
— and several answer an automated request with 403 while serving a human
perfectly. So: HEAD and GET are both tried and the best answer wins; only
404/410 is treated as unambiguous for a third party; anything still refusing
is re-checked in a real browser; and whatever is left is reported as
*unverified* rather than failed. Sanlam's own host is held to the strict
standard — they control it, so any error there is a real defect.

**Baseline the link set, per page.** Resolving every link proves nothing is
broken. It cannot prove nothing has gone *missing*: a page that quietly loses
half its navigation still passes, because everything left resolves perfectly.
Each page has its own committed snapshot in `fixtures/*.baseline.json`. A link
present at baseline and absent now fails the run. New links are reported, not
failed — accept them deliberately with `npm run baseline:update`.

## Running it in CI

**The suite cannot currently verify anything from a GitHub-hosted runner**, and
the pipeline says so instead of hiding it.

Sanlam's WAF 403s those runners, so every test hits the bot-block skip. A skip
is a pass as far as Playwright's exit code goes, so the run would report a
green tick against a suite that checked nothing — which is worse than a red
one, because a green tick gets believed and the next real regression sails
straight through it. `scripts/assert-suite-ran.mjs` runs after the tests,
reads `test-results/junit.xml`, and fails the job when every test skipped,
printing the diagnosis and the options.

To get real CI coverage, in order of preference:

1. **A self-hosted runner with South African egress.** The suite passes from an
   unblocked address; nothing in the code needs to change.
2. **Point `BASE_URL` at an environment that does not block automation** — a
   staging distribution without the WAF rule, or an allowlisted egress.
3. **Run it locally** — `npm test` passes from an unblocked address, which is
   how the findings in this README were produced.

Do not "fix" this by deleting the bot-block patterns. That would turn a
truthful skip into 126 fabricated broken links.

## CI and reports

`.github/workflows/playwright.yml` runs on push to `main`, on PRs, every third
day, and on manual dispatch. Reports upload as a GitHub artifact always, and
publish to S3 when the AWS pieces are configured.

**AWS is bootstrapped** (2026-09-10): bucket `sanlam-suite-reports`, region
`eu-west-1`, role `sanlam-web-framework-report-publisher`, with
`AWS_ROLE_ARN`, `AWS_REGION` and `REPORT_BUCKET` set on the repo. Reports
publish to
`http://sanlam-suite-reports.s3-website.eu-west-1.amazonaws.com/reports/latest/index.html`.

`eu-west-1` rather than `af-south-1` deliberately: every other repo in the
group publishes there, including the two other South African targets. The
reports are static HTML, so region latency is irrelevant next to having one
place to look.

To recreate it from scratch:

```bash
./scripts/setup-aws-reports.sh sanlam-suite-reports eu-west-1 Miss-Kay/sanlam-web-framework
```

Then set `AWS_ROLE_ARN` (secret), `AWS_REGION` and `REPORT_BUCKET` (variables)
as the script prints.

Two things that script gets right and are easy to get wrong by hand:

- **One IAM role per repo.** The role name derives from the repo, and the
  script refuses to repoint a role that another repo already trusts. A shared
  role means bootstrapping the second repo silently breaks the first one's CI.
- **Both OIDC subject forms are trusted.** This GitHub account issues
  immutable subject IDs (`repo:owner@86423962/name@<repoid>:*`), and a policy
  matching only the classic form fails with an opaque
  `sts:AssumeRoleWithWebIdentity` error.

## Known gaps

- The scan covers the six top-of-funnel entry pages, not the whole estate.
  Deeper product and article pages are reached from them but not themselves
  scanned; adding one is a row in `scanTargets` plus a baseline capture.
- The mobile project covers the drawer's top level. The sub-panels behind each
  pillar's chevron are not opened.
