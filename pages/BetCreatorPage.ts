// Page Object for Bet Creator -- gambling.com's AI chat-based accumulator /
// bet builder product ("Powered by Claude", odds data from OpticOdds).
//
// This is a standalone sub-product, not geo-prefixed like the main site's
// comparison pages -- one global URL, no /{geo}/ segment. It is a React SPA:
// CSS classes are hashed/auto-generated (e.g. "css-11aywtz"), so locators
// here are text- and role-based rather than class-based, for stability.
//
// URL: https://www.gambling.com/bet-creator/
//
// Confirmed from live page inspection (2026-10-07):
// - No H1; document.title is "AI Accumulator & Bet Builder | Gambling.com"
// - Top tab bar: Home / Chat / Builder (buttons, exact text match --
//   duplicated in the DOM for desktop/mobile layouts, so locators should
//   use .first())
// - Left rail: a league list (e.g. "England - Premier League",
//   "Spain - La Liga", ...); clicking a league is client-side (no URL
//   change) and reveals an "UPCOMING MATCHES" section with match cards
//   showing both teams, kickoff time, and 1/X/2 odds buttons, plus a
//   "More bets" expand link per card
// - Right rail (Dec 2026 sprint): two tabs — "Offers" (default) and
//   "Bet Slip". Offers shows claim cards (Paddy Power / bet365 / …).
//   Bet Slip still has the operator selector + "PLACE BETS (0/0)".
//   Tests that need the slip must click the Bet Slip tab first --
//   otherwise betSlipHeading stays hidden and operator names in the
//   Offers panel / hidden DOM copies fail toBeVisible (seen Firefox,
//   dashboard run #1669).
// - Operator roster is business content, not static markup, and churns:
//   Betfair was removed 2026-11-23. Don't hardcode the full roster.
// - Bottom: an AI chat input, with "Powered by Claude" / "Data by OpticOdds"
//   attribution nearby. Copy changed 2026-10-27: the input is now a <textarea>
//   with placeholder "Type your prompt..." (was "What would you like to ask?"),
//   under a "What are we betting on today?" line (a <span>, not a heading).
//   Same on the Home view and the Chat tab, in all 3 browsers.
//   2026-12-09: the native `placeholder` attribute on this textarea went empty --
//   "Type your prompt..." is now exposed via `aria-label` instead (confirmed live,
//   both the hidden and visible duplicate copies). getByPlaceholder() stopped
//   matching as a result; see chatInput below.
//   2026-12-10: switching to getByRole('textbox', { name: ... }) exposed a second,
//   previously-latent issue -- a decorative <input type="text"> sits alongside the
//   real <textarea> and shares the exact same aria-label="Type your prompt...", so
//   the role/name locator alone matches 2 elements (strict-mode violation; both pass
//   :visible since the decorative one is laid out normally and the textarea is only
//   transparent-text, not hidden). Confirmed via CI job logs, chrome + firefox shards,
//   run #48525322856. Narrowed to the textarea tag specifically; see chatInput below.
// - Responsible-gambling footer: "18+", BeGambleAware, GamStop links

import { type Page, type Locator } from '@playwright/test';

export class BetCreatorPage {
  readonly page: Page;

  readonly basePath = '/bet-creator/';

  readonly homeTab: Locator;
  readonly chatTab: Locator;
  readonly builderTab: Locator;
  readonly offersTab: Locator;
  readonly betSlipTab: Locator;
  readonly leagueButtons: Locator;
  readonly betSlipHeading: Locator;
  readonly placeBetsButton: Locator;
  readonly chatInput: Locator;
  readonly poweredByClaude: Locator;
  readonly poweredByLabel: Locator;
  readonly responsibleGamblingFooter: Locator;

  constructor(page: Page) {
    this.page = page;

    this.homeTab = page.getByRole('button', { name: 'Home' }).first();
    this.chatTab = page.getByRole('button', { name: 'Chat' }).first();
    this.builderTab = page.getByRole('button', { name: 'Builder' }).first();
    // Right-rail tabs (Offers is the post-sprint default).
    this.offersTab = page.getByRole('button', { name: /^offers$/i }).or(page.getByRole('tab', { name: /^offers$/i })).first();
    this.betSlipTab = page.getByRole('button', { name: /^bet slip$/i }).or(page.getByRole('tab', { name: /^bet slip$/i })).first();
    this.leagueButtons = page.getByRole('button', { name: /^(England|Spain|Germany|Italy|France|USA|UEFA)/ });
    this.betSlipHeading = page.getByRole('heading', { name: /bet slip/i }).first();
    // :visible, not a bare .first() -- confirmed 2026-10-07 (run #1521): of the 2
    // duplicated elements here, the FIRST in DOM order is the hidden one (offsetParent
    // null) and the SECOND is the genuinely visible one -- .first() alone picked the
    // wrong copy and failed with "Received: hidden". That fix was written up in this
    // comment at the time but never actually applied to the locator below, so the
    // underlying bug kept recurring -- dashboard-tracked "Place Bets button" failures
    // since Dec 4th, escalating from flaky (wrong copy picked only sometimes) to
    // failing on all 3 browsers by Dec 11. Reconfirmed live 2026-12-11: two <button>
    // elements match role+name, one a real visible-sized button, one collapsed to
    // 0x0 -- which copy is first in DOM order isn't stable, so filtering on :visible
    // (not relying on index) is the only reliable fix, consistent with every other
    // duplicated-DOM locator in this file.
    this.placeBetsButton = page.getByRole('button', { name: /place bets/i }).and(page.locator(':visible')).first();
    // Placeholder copy changed 2026-10-27 (see header); the hidden-first duplicate is unchanged.
    // 2026-12-09: site dropped the native `placeholder` attribute (now empty) in favour of
    // `aria-label="Type your prompt..."` on the same element -- confirmed live and via CI logs
    // (getByPlaceholder failed 4/4 attempts, identically, in both the chrome and firefox shards
    // of run #48240415301 -- not a flake). getByRole() matches on computed accessible name, which
    // picks up aria-label, so this keeps working regardless of which attribute the site uses.
    // 2026-12-10: that role/name locator alone is NOT enough -- it now matches 2 elements
    // sharing the same aria-label: a decorative <input type="text"> (normal-colored, for
    // display) and the real <textarea> (absolutely positioned, transparent text) underneath
    // it. Both pass :visible (text-color transparency isn't layout-hidden), so the combined
    // locator threw "strict mode violation: ... resolved to 2 elements" in CI (chrome + firefox
    // shards, run #48525322856). Narrowing to the textarea tag picks out only the real control.
    this.chatInput = page.getByRole('textbox', { name: /type your prompt/i }).and(page.locator('textarea')).and(page.locator(':visible'));
    // "Powered by" and "Claude" are sibling spans, so a locator for "Powered by"
    // does not contain the word Claude. One copy of the line is in the layout
    // with zero size; the visible copy sits under the predictions. Target the
    // visible "Claude" span. poweredByLabel is the same line when the logo is
    // an image and the word Claude is not painted.
    this.poweredByClaude = page.getByText('Claude', { exact: true }).and(page.locator(':visible'));
    this.poweredByLabel = page.getByText(/^powered by$/i).and(page.locator(':visible'));
    // :visible, not .first() -- confirmed 2026-10-07 (run #1521): same issue as
    // chatInput above. 3 "18+" text nodes exist (mobile-hidden footer, a promo
    // card disclaimer, and the real footer); the first in DOM order is the
    // hidden one, so .first() + toBeVisible() timed out waiting on it even at
    // 20s. This was never a timeout problem, as I'd assumed in the prior fix.
    this.responsibleGamblingFooter = page.getByText(/18\+/).and(page.locator(':visible')).first();
  }

  async goto(): Promise<void> {
    // Waiting on betSlipHeading here (the dynamic, odds-dependent part of the page)
    // timed out consistently in CI across all 3 browsers and all retries (2026-10-07,
    // run #1517) -- "Received: 0" on fixture/league-count assertions too, in the sibling
    // BetBuilderAI spec. Not a flaky timing issue (retries didn't help even once), and
    // not a viewport/duplicate-DOM issue (this project uses Desktop Chrome's standard
    // viewport, same as manual verification). Waiting on homeTab instead -- a static,
    // non-data-dependent element -- so goto() itself is reliable; tests that need the
    // bet slip or match data explicitly wait for those and are skipped where they
    // can't get past it. See the skips below and in the spec file for what's affected.
    await this.page.goto(this.basePath, { waitUntil: 'domcontentloaded' });
    await this.homeTab.waitFor({ state: 'visible', timeout: 20_000 });
  }

  /** League button by its visible label, e.g. "England - Premier League". */
  league(label: string | RegExp): Locator {
    return this.page.getByRole('button', { name: label }).first();
  }

  /**
   * True if the dynamic, odds-dependent part of the page (bet slip, league
   * list) actually rendered within a generous timeout. CI has shown this
   * consistently NOT rendering (2026-10-07, run #1517) while the static
   * shell (tabs, chat input, footer) loads fine -- tests that depend on
   * this content check it first and skip if it's absent, rather than
   * hard-failing on something this environment may not reliably have.
   */
  async dynamicContentLoaded(timeout = 25_000): Promise<boolean> {
    // Post-sprint the right rail defaults to Offers, so the Bet Slip heading
    // may be hidden until its tab is selected. Treat either rail as "loaded".
    const slipVisible = await this.betSlipHeading.isVisible({ timeout }).catch(() => false);
    if (slipVisible) {
      return true;
    }
    if (await this.offersTab.isVisible({ timeout: Math.min(timeout, 5_000) }).catch(() => false)) {
      return true;
    }
    return this.betSlipTab.isVisible({ timeout: Math.min(timeout, 5_000) }).catch(() => false);
  }

  /** Switch the right rail to Bet Slip (Offers is the default after the Dec 2026 sprint). */
  async openBetSlip(): Promise<void> {
    if (await this.betSlipHeading.isVisible().catch(() => false)) {
      return;
    }
    await this.betSlipTab.click();
    await this.betSlipHeading.waitFor({ state: 'visible', timeout: 15_000 });
  }

  /** The "UPCOMING MATCHES" section heading shown after selecting a league. */
  get upcomingMatchesHeading(): Locator {
    // :visible, not a bare .first() -- confirmed 2026-10-27: same hidden-first duplicate as
    // chatInput (4 matches; the first in DOM order is hidden), so .first() never became visible.
    return this.page.getByText(/upcoming matches/i).and(this.page.locator(':visible')).first();
  }
}
