import { type Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { ComparisonPage, type ComparisonPageConfig } from '../../pages/ComparisonPage';
import { isOnGamblingComHost } from './affiliateUrl';

export interface OplistSubPageConfig {
  name: string;
  url: string;
  expectedCardCountMin: number;
}

export interface OplistGeoSuiteOptions {
  /** Prefix for `test.describe` titles, e.g. `Bonus Pages` or `Betting Sites`. */
  suiteLabel: string;
  pages: ComparisonPageConfig[];
  /** Skip the card-count floor assertion (CI personalization). */
  skipCardCount?: boolean | ((config: ComparisonPageConfig) => boolean);
  skipCardCountReason?: string;
  /**
   * Skip the ENTIRE geo suite on Firefox in CI (boolean, or per-config predicate). The operator
   * list (`li.operator-item`) never renders for Firefox from the CI datacenter IP, so
   * `ComparisonPage.goto`'s wait times out and every test in the describe fails at beforeEach. This
   * is a bot-detection/personalization variant keyed on Firefox's fingerprint — NOT geo IP gating:
   * Chrome/WebKit in the same CI job load the list fine, and Firefox loads it fine from a real/local
   * IP (verified 2026-08-06, chrome+firefox pass locally). See #925.
   */
  skipBrowserFingerprintCi?: boolean | ((config: ComparisonPageConfig) => boolean);
  /** Extra setup before `ComparisonPage.goto` (e.g. block VWO). */
  beforeEachExtra?: (page: Page) => Promise<void>;
}

export interface OplistSubPageSuiteOptions {
  suiteLabel: string;
  subPages: OplistSubPageConfig[];
  skipCardCount?: boolean;
  skipCardCountReason?: string;
  beforeEachExtra?: (page: Page) => Promise<void>;
}

/** Escape a string for use inside a RegExp (URL path matching). */
export function escapeForRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DEFAULT_CARD_COUNT_SKIP =
  'CI datacenter IP receives a reduced personalization variant (2–3 cards) from gdc-oplist-d1-worker-api / adtech-personalisation-api — CI environment limitation, unrelated to VWO. Re-enable once personalization exclusion is sorted with the site team.';

const BROWSER_FINGERPRINT_CI_SKIP_REASON =
  'CI + Firefox/WebKit only: the operator list (li.operator-item) never renders for these browsers from the CI datacenter IP, so ComparisonPage.goto times out and every test in this describe fails at beforeEach. This is a bot-detection/personalization variant keyed on browser fingerprint — NOT geo IP gating: Chrome in the same CI job loads the list fine, and Firefox/WebKit load it fine from a real/local IP (Firefox verified 2026-08-06; WebKit started failing the same way as of run #1450, 2026-10-05 -- the fingerprint-based blocking evidently expanded to cover it too). Observed on US Sportsbooks (#925). BACKLOG: browser-fingerprint variant of the mapped-region CI-IP personalization work — distinct from the geo card-count reduction above.';

export const OPLIST_REMOVED_SKIP_REASON =
  'Oplist intentionally removed from this page by an editor (confirmed 2026-12-08 — Slack, Chloe Christie: "An editor turned off the oplist on it so it\'s as expected"). The page itself still returns 200 with full editorial content, but ComparisonPage.goto()\'s wait for the first operator card would hang until the test timeout and fail every test in this describe at beforeEach. Page health is still covered by registerOplistHttpAudit. See ComparisonPageConfig.oplistRemoved — remove that flag (and this skip will stop firing) if/when the oplist is restored.';

/**
 * Shared T1–T12 oplist coverage used by bonus-offers and betting-sites.
 * Call once per suite file with that file’s configs.
 */
export function registerOplistGeoSuite(options: OplistGeoSuiteOptions): void {
  const {
    suiteLabel,
    pages,
    skipCardCount = false,
    skipCardCountReason = DEFAULT_CARD_COUNT_SKIP,
    skipBrowserFingerprintCi = false,
    beforeEachExtra,
  } = options;

  for (const config of pages) {
    test.describe(`${suiteLabel} — ${config.name}`, () => {
      let oplist: ComparisonPage;

      test.beforeEach(async ({ page, browserName }) => {
        // Editor has intentionally removed the oplist from this page — skip the whole
        // describe before we ever call goto(), which would otherwise hang waiting for
        // a card that will never attach. See OPLIST_REMOVED_SKIP_REASON.
        test.skip(!!config.oplistRemoved, OPLIST_REMOVED_SKIP_REASON);

        // #925: skip before goto() — the li.operator-item wait times out for Firefox/WebKit in CI,
        // so every test here would otherwise fail at beforeEach. See BROWSER_FINGERPRINT_CI_SKIP_REASON.
        const skipBfCi = typeof skipBrowserFingerprintCi === 'function' ? skipBrowserFingerprintCi(config) : skipBrowserFingerprintCi;
        test.skip(
          skipBfCi && !!process.env.CI && (browserName === 'firefox' || browserName === 'webkit'),
          BROWSER_FINGERPRINT_CI_SKIP_REASON
        );

        if (beforeEachExtra) await beforeEachExtra(page);
        oplist = new ComparisonPage(page);
        await oplist.goto(config.url);
      });

      test('@regression page loads with correct URL', async ({ page }) => {
        await expect(page).toHaveURL(new RegExp(escapeForRegex(config.url)));
      });

      test(`@regression at least ${config.expectedCardCountMin} operator cards are present`, async () => {
        const shouldSkip =
          typeof skipCardCount === 'function' ? skipCardCount(config) : skipCardCount;
        test.skip(shouldSkip, skipCardCountReason);
        const count = await oplist.cards.count();
        expect(
          count,
          `Expected at least ${config.expectedCardCountMin} cards on ${config.name}, got ${count}`,
        ).toBeGreaterThanOrEqual(config.expectedCardCountMin);
      });

      test('@regression first card has operator name and position data attributes', async () => {
        const card = oplist.nthCard(0);
        const operator = await oplist.operatorName(card);
        const position = await oplist.position(card);
        expect(operator, 'data-operator should be non-empty on first card').toBeTruthy();
        expect(position, 'data-position should be non-empty on first card').toBeTruthy();
      });

      test('@regression first card operator logo is attached with a valid src', async () => {
        const card = oplist.nthCard(0);
        const logo = oplist.logoImg(card);
        await expect(logo).toBeAttached();
        const src = await logo.getAttribute('src');
        expect(src?.trim().length, 'Logo src should not be empty').toBeGreaterThan(0);
      });

      test('@regression first card CTA link has a /go/ affiliate href', async () => {
        const card = oplist.nthCard(0);
        const cta = oplist.ctaLink(card);
        await expect(cta).toBeVisible();
        const href = await cta.getAttribute('href');
        expect(href, 'CTA href should be present').toBeTruthy();
        expect(href, 'CTA should point to an affiliate /go/ redirect').toMatch(/\/go\//);
      });

      test('@regression first card CTA opens affiliate redirect in a new tab', async () => {
        const card = oplist.nthCard(0);
        const href = await oplist.ctaLink(card).getAttribute('href');
        expect(href, 'CTA href should point through /go/ before navigation').toMatch(/\/go\//);

        const affiliateTab = await oplist.openCtaAffiliateTab(card);
        await expect
          .poll(() => affiliateTab.url(), { timeout: 20_000 })
          .not.toMatch(/^about:blank$/);

        const affiliateUrl = affiliateTab.url();
        if (isOnGamblingComHost(affiliateUrl)) {
          expect(affiliateUrl, 'On-site affiliate hops must stay on /go/').toContain('/go/');
        } else {
          expect(affiliateUrl, 'Off-site redirect should be https').toMatch(/^https:\/\//);
        }
        await affiliateTab.close();
      });

      test('@regression first card has offer text', async () => {
        const card = oplist.nthCard(0);
        const offer = await oplist.offerText(card);
        expect(offer?.trim().length, 'data-offer should not be empty').toBeGreaterThan(0);
      });

      test(`@regression first card terms text contains ${config.ageLimit}`, async () => {
        // Some operators (e.g. US Fanatics) put verbose bonus T&Cs in the terms slot without
        // the age line — same pattern as comparison-page T11. Assert age limit among the first 5.
        const matches: string[] = [];
        const checkUpTo = Math.min(await oplist.cards.count(), 5);
        for (let i = 0; i < checkUpTo; i++) {
          const text = (await oplist.termsText(oplist.nthCard(i)).textContent()) ?? '';
          if (text.includes(config.ageLimit)) matches.push(text);
        }
        expect(
          matches.length,
          `Expected at least one of the first ${checkUpTo} cards to include "${config.ageLimit}" in terms`,
        ).toBeGreaterThan(0);
      });

      if (config.hasBadge) {
        test('@regression first card has a regulator badge', async () => {
          const card = oplist.nthCard(0);
          await expect(oplist.regulatorBadge(card)).toBeAttached();
        });
      }

      if (config.hasReviewLink !== false) {
        test('@regression first card review link is present', async ({ page }) => {
          const cardWithReview = oplist.cards
            .filter({ has: page.locator('a.operator-review-link, a[class*="review-link"]') })
            .first();
          await expect(cardWithReview).toBeAttached();
          const reviewLink = oplist.reviewLink(cardWithReview);
          await expect(reviewLink).toBeAttached();
          const href = await reviewLink.getAttribute('href');
          expect(href?.trim().length, 'Review link href should not be empty').toBeGreaterThan(0);
        });
      }

      test('@regression first card rank label is visible', async () => {
        const card = oplist.nthCard(0);
        const rank = oplist.rankLabel(card);
        // Refresh oplist ribbon is aria-hidden (decorative); legacy ranking div is visible.
        // Legacy markup can include a leading newline in textContent (e.g. "\n1" on DE Sports).
        await expect(rank).toBeAttached();
        await expect(rank).toHaveText(/^\s*\d+\s*$/);
      });

      test('@regression top 3 cards have distinct operator names', async () => {
        const count = await oplist.cards.count();
        const checkUpTo = Math.min(count, 3);
        const names: string[] = [];
        for (let i = 0; i < checkUpTo; i++) {
          const card = oplist.nthCard(i);
          const name = await oplist.operatorName(card);
          expect(name, `Card ${i} is missing data-operator`).toBeTruthy();
          expect(names, `Duplicate operator name "${name}" at card ${i}`).not.toContain(name);
          names.push(name!);
        }
      });
    });
  }
}

/** Lightweight smoke for filtered sub-category oplist URLs. */
export function registerOplistSubPageSuite(options: OplistSubPageSuiteOptions): void {
  const {
    suiteLabel,
    subPages,
    skipCardCount = false,
    skipCardCountReason = DEFAULT_CARD_COUNT_SKIP,
    beforeEachExtra,
  } = options;

  for (const subPage of subPages) {
    test.describe(`${suiteLabel} — ${subPage.name}`, () => {
      let oplist: ComparisonPage;

      test.beforeEach(async ({ page }) => {
        if (beforeEachExtra) await beforeEachExtra(page);
        oplist = new ComparisonPage(page);
        await oplist.goto(subPage.url);
      });

      test('@regression page URL is correct', async ({ page }) => {
        await expect(page).toHaveURL(new RegExp(escapeForRegex(subPage.url)));
      });

      test(`@regression at least ${subPage.expectedCardCountMin} operator cards are present`, async () => {
        test.skip(skipCardCount, skipCardCountReason);
        const count = await oplist.cards.count();
        expect(
          count,
          `Expected at least ${subPage.expectedCardCountMin} cards on ${subPage.name}`,
        ).toBeGreaterThanOrEqual(subPage.expectedCardCountMin);
      });

      test('@regression first card CTA has a /go/ affiliate href', async () => {
        const card = oplist.nthCard(0);
        const cta = oplist.ctaLink(card);
        await expect(cta).toBeVisible();
        const href = await cta.getAttribute('href');
        expect(href).toMatch(/\/go\//);
      });

      test('@regression first card has offer text', async () => {
        const card = oplist.nthCard(0);
        const offer = await oplist.offerText(card);
        expect(offer?.trim().length).toBeGreaterThan(0);
      });
    });
  }
}

/** Browser-free parallel HTTP 200 sweep. */
export function registerOplistHttpAudit(
  describeTitle: string,
  urls: { name: string; url: string }[],
): void {
  test.describe(describeTitle, () => {
    test('@regression @audit all page URLs return HTTP 200', async ({ request }) => {
      test.setTimeout(60_000);
      const results = await Promise.all(
        urls.map(async ({ name, url }) => {
          const response = await request.get(url, { timeout: 15_000 });
          return { name, url, status: response.status() };
        }),
      );
      for (const { name, url, status } of results) {
        expect(status, `[${name}] ${url} returned HTTP ${status}`).toBe(200);
      }
    });
  });
}
