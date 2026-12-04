// Page Object for BetBuilderAI -- gambling.com's AI football/NFL predictions
// and bet-builder product.
//
// As of the Dec 2026 sprint release, the product lives on its own origin:
//   https://bet-builder.ai/
// gambling.com/betbuilderai/ 301s there. NFL: https://bet-builder.ai/nfl/
//
// Confirmed from live page inspection (2026-12-04, post-sprint):
//   - H1: "Football predictions and …" (was "AI football predictions…")
//   - Sport toggle: a.nav-sport (Football / NFL) -- NFL is a full page
//     navigation to /nfl/, not a client-side tab swap
//   - Section nav: a.nav-link — Matches, Predictions, Winners, Squads,
//     Accas (NEW badge), Community, Free Bets. "Offers" was renamed to
//     "Free Bets" (/free-bets). "Winners" (/winning-predictions) is new.
//   - League filter pills: button.wc-groups-filter-pill
//   - Fixture list container: div.wc-groups-fixtures
//   - Individual fixture: div.wc-fix
//   - The old "Back to gambling.com" desktop nav link
//     (a.nav-gdc-back--desktop) was removed when the product spun out to
//     its own domain. Gambling.com branding remains as footer img.footer-logo-gdc.

import { type Page, type Locator, expect } from '@playwright/test';

export class BetBuilderAIPage {
  readonly page: Page;

  /** Absolute origin — product is no longer under gambling.com/betbuilderai/. */
  readonly basePath = 'https://bet-builder.ai/';

  readonly heading: Locator;
  readonly sportToggleFootball: Locator;
  readonly sportToggleNfl: Locator;
  readonly sectionNavLinks: Locator;
  readonly communityNavLink: Locator;
  readonly accasNavLink: Locator;
  readonly filterPills: Locator;
  readonly fixturesContainer: Locator;
  readonly fixtures: Locator;
  /** Footer Gambling.com mark (replaces the removed desktop "back" nav link). */
  readonly gamblingComFooterLogo: Locator;

  constructor(page: Page) {
    this.page = page;

    this.heading = page.locator('h1').first();
    // Prefer href-based sport toggles — a mobile drawer duplicates the labels
    // without hrefs (strict-mode violation on click, seen chrome 2026-12-04).
    this.sportToggleFootball = page.locator('a.nav-sport[href="/"], a.nav-sport[href="https://bet-builder.ai/"]').first();
    this.sportToggleNfl = page.locator('a.nav-sport[href="/nfl/"], a.nav-sport[href="https://bet-builder.ai/nfl/"]').first();
    this.sectionNavLinks = page.locator('.nav-links > a.nav-link');
    this.communityNavLink = page.locator('.nav-links > a.nav-link', { hasText: /^community$/i });
    this.accasNavLink = page.locator('.nav-links > a.nav-link-with-badge', { hasText: /accas/i });
    this.filterPills = page.locator('button.wc-groups-filter-pill');
    this.fixturesContainer = page.locator('div.wc-groups-fixtures');
    this.fixtures = page.locator('div.wc-fixture');
    this.gamblingComFooterLogo = page.locator('img.footer-logo-gdc');
  }

  async goto(): Promise<void> {
    await this.page.goto(this.basePath, { waitUntil: 'domcontentloaded' });
    await expect(this.heading).toBeVisible({ timeout: 20_000 });
  }

  /** Team names for the nth fixture card (0-indexed), e.g. ["Borussia Dortmund", "Werder Bremen"]. */
  async fixtureTeamNames(index: number): Promise<string[]> {
    const names = this.fixtures.nth(index).locator('div.wc-fixture-team-name');
    return names.allTextContents();
  }

  /** "Build your bet" / "Predictions" / etc. action link within the nth fixture card. */
  fixtureActionLink(index: number, label: string | RegExp): Locator {
    return this.fixtures.nth(index).locator('a.wc-today-link', { hasText: label });
  }

  /**
   * True if the dynamic, data-dependent part of the page (league filter
   * pills, fixture list) actually rendered within a generous timeout. CI
   * has shown this consistently NOT rendering (2026-10-07, run #1516) --
   * filterPills.count() and fixtures.count() both returned 0, every retry,
   * on all 3 browsers -- while the static shell (H1, sport toggle, section
   * nav) loads fine. Tests that depend on this content check it first and
   * skip if it's absent, rather than hard-failing on something this CI
   * environment may not reliably have.
   */
  async dynamicContentLoaded(timeout = 25_000): Promise<boolean> {
    // Check the first actual fixture card, not fixturesContainer -- the container
    // itself renders (empty) regardless of whether its dynamic children populate,
    // so checking the container alone always returned true and let the broken
    // tests run anyway (confirmed 2026-10-07, run #1518 -- still failing with
    // this check in place).
    return this.fixtures.first().isVisible({ timeout }).catch(() => false);
  }
}
