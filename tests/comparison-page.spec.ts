import { test, expect } from '../fixtures/test';
import { ComparisonPage, comparisonPages } from '../pages/ComparisonPage';
import { FirstPartyPageGuards, unexpectedPageErrors, unexpectedConsoleErrors } from './helpers/firstPartyPageGuards';
import { blockVwoExperiments } from './helpers/vwo';
import { OPLIST_REMOVED_SKIP_REASON } from './helpers/oplistSuite';

// Keep every test in this file out of VWO A/B experiments so operator-card counts
// are deterministic (control page, not a reduced-card variant). See helpers/vwo.ts.
test.beforeEach(async ({ page }) => {
  await blockVwoExperiments(page);
});

// Parameterised suite — one describe block per entry in comparisonPages.
// To add a new geo or category: add an entry to comparisonPages in
// pages/ComparisonPage.ts — no changes needed here.

for (const config of comparisonPages) {
  test.describe(config.name, () => {

    // Editor has intentionally removed the oplist from this page — skip the whole describe
    // before we ever call goto(), which would otherwise hang waiting for a card that will
    // never attach (60s timeout per test). This file parameterises directly over
    // comparisonPages instead of calling registerOplistGeoSuite (see tests/helpers/oplistSuite.ts,
    // used by betting-sites.spec.ts / bonus-offers.spec.ts), so it needs its own copy of the
    // same guard. See ComparisonPageConfig.oplistRemoved / OPLIST_REMOVED_SKIP_REASON.
    test.beforeEach(() => {
      test.skip(!!config.oplistRemoved, OPLIST_REMOVED_SKIP_REASON);
    });

    // #925-family: the US Sportsbooks operator list (li.operator-item) does not render for Firefox
    // from the CI datacenter IP — a browser-FINGERPRINT personalization variant, NOT geo IP gating
    // (chrome in the same CI job loads it fine, and Firefox loads it fine from a real/local IP).
    // Skip that exact combination so ComparisonPage.goto's card wait doesn't time out every
    // US Sportsbooks test. Same as the Betting Sites #925 skip. Originally Firefox-only (chrome and
    // webkit confirmed unaffected at the time) -- webkit started failing the same way as of run
    // #1450 (2026-10-05), so this now also skips webkit.
    test.beforeEach(({ browserName }) => {
      test.skip(
        config.name === 'US Sportsbooks' && !!process.env.CI && (browserName === 'firefox' || browserName === 'webkit'),
        'US Sportsbooks operator list does not render for Firefox/WebKit from the CI datacenter IP — browser-fingerprint personalization variant (same as Betting Sites #925), NOT geo. Chrome in CI and a real/local IP are unaffected. BACKLOG: browser-fingerprint CI variant.',
      );
    });

    // ── Universal tests (T1–T8) ───────────────────────────────────────────────
    // These run against every entry in the array — no conditional skipping.

    // T1 ─ @smoke ─────────────────────────────────────────────────────────────
    test(`${config.name} — @smoke @regression page loads with HTTP 200 and non-empty title`, async ({ page }) => {
      const cp = new ComparisonPage(page);
      const response = await cp.goto(config.url);
      expect(response?.status()).toBeLessThan(400);
      expect(await page.title()).toBeTruthy();
    });

    // T2 ─ @smoke ─────────────────────────────────────────────────────────────
    test(`${config.name} — @smoke @regression comparison list of operator cards is visible`, async ({ page }) => {
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      await expect(cp.cards.first()).toBeVisible();
    });

    // T3 ─ @smoke ─────────────────────────────────────────────────────────────
    // US Casino SKIPPED in CI — CI environment limitation, not a site regression.
    // The CI runner's IP is geo-classified into an operator-list region that server-renders
    // only 2–3 operators for /us/online-casinos, vs the full list (18) a UK/IE visitor sees.
    // CONFIRMED root cause: IP-based geo-classification, keyed on the op_list_region_*
    // cookies (op_list_region_us / op_list_region_ie). The list is server-rendered per
    // region — not a client XHR — so this is the same op-list personalization family as
    // PR #109's bonus-offers skip. Unrelated to VWO (already blocked in beforeEach — ruled
    // out, same as PR #109).
    //
    // BACKLOG — DESIGN-LEVEL, not just "unblock CI": the correct long-term fix is to make
    // this assertion GEO-AWARE — assert the operator count that matches the region the page
    // was actually served for — rather than a permanent skip. Re-enable once either the test
    // is made geo-aware, or CI personalization/geo exclusion is sorted with the site team.
    test(`${config.name} — @smoke @regression at least ${config.expectedCardCountMin} operator cards rendered`, async ({ page }) => {
      test.skip(config.name === 'US Casino', 'US Casino: CI runner IP is geo-classified into a reduced operator-list region (2–3 cards vs 18 for a UK/IE visitor), server-rendered per region via the op_list_region_* cookies — a CI/IP-geo limitation, not a site regression, and unrelated to VWO. Same op-list personalization family as PR #109. BACKLOG (design-level, not just unblock-CI): the correct long-term fix is a GEO-AWARE assertion (assert the count matching the served region), not a permanent skip. Re-enable once the test is made geo-aware or CI geo exclusion is sorted with the site team.');
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      if (config.hasOplistPagination) {
        await cp.expandOplistToMinimum(config.expectedCardCountMin);
      }
      expect(await cp.cards.count()).toBeGreaterThanOrEqual(config.expectedCardCountMin);
    });

    // T4 ─ @smoke ─────────────────────────────────────────────────────────────
    // US Casino skipped in CI — depends on the first 5 cards existing; same
    // op_list_region_* IP-geo reduction (2–3 cards) as the T3 card-count skip. See T3.
    test(`${config.name} — @smoke @regression first 5 cards each have logo, CTA link, and operator name`, async ({ page }) => {
      test.skip(config.name === 'US Casino', 'US Casino: iterates the first 5 operator cards, but the CI runner IP is geo-classified into a reduced operator-list region that server-renders only 2–3 cards (op_list_region_* cookies) — same CI/IP-geo root cause as the T3 card-count skip in this file and PR #109/#111, unrelated to VWO. BACKLOG (design-level, not just unblock-CI): make this geo-aware rather than a permanent skip. Re-enable once the test is made geo-aware or CI geo exclusion is sorted with the site team.');
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      await Promise.all(
        Array.from({ length: 5 }, async (_, i) => {
          const card = cp.nthCard(i);
          await expect(cp.logoImg(card)).toBeVisible();
          expect(await cp.ctaLink(card).getAttribute('href')).toMatch(/\/go\//);
          expect(await cp.operatorName(card)).toBeTruthy();
        }),
      );
    });

    // T5 ─ @smoke ─────────────────────────────────────────────────────────────
    test(`${config.name} — @smoke @regression all CTA links match the /go/ affiliate pattern`, async ({ page }) => {
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      const count = await cp.cards.count();
      const hrefs = await Promise.all(
        Array.from({ length: count }, (_, i) => cp.ctaLink(cp.nthCard(i)).getAttribute('href')),
      );
      for (const href of hrefs) {
        expect(href).toMatch(/^\/go\//);
      }
    });

    // T6 ─ @smoke ─────────────────────────────────────────────────────────────
    test(`${config.name} — @smoke @regression first 10 cards each have product-type, position, and offer attributes`, async ({ page }) => {
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      const limit = Math.min(10, await cp.cards.count());
      await Promise.all(
        Array.from({ length: limit }, async (_, i) => {
          const card = cp.nthCard(i);
          expect(await cp.productType(card)).toBeTruthy();
          expect(await cp.position(card)).toBeTruthy();
          expect(await cp.offerText(card)).toBeTruthy();
        }),
      );
    });

    // T7 ─ @regression ────────────────────────────────────────────────────────
    // Comparison pages use lazy-loaded images for performance. Off-screen logos
    // are intentionally not decoded until viewport-visible. We assert the first
    // card's logo loads as a smoke check; per-operator logo coverage belongs in
    // a separate visual regression test.
    test(`${config.name} — @regression first operator logo loads successfully`, async ({ page }) => {
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      const img = cp.logoImg(cp.nthCard(0));
      await img.scrollIntoViewIfNeeded();
      const loaded = await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);
      expect(loaded).toBe(true);
    });

    // T8 ─ @regression ────────────────────────────────────────────────────────
    // Console: only `pageerror` and `console.error` attributed to a gambling.com script URL
    // (third-party CMP noise such as CookieYes CORS is ignored). Network: first-party failures only;
    // Cloudflare RUM beacons (/cdn-cgi/rum) are excluded as they fail transiently without affecting UX.
    test(`${config.name} — @regression no console errors and no failed first-party network requests`, async ({ page }) => {
      test.skip(
        !!config.skipFirstPartyHealthCheck,
        'First-party health check skipped — known content assets product will not fix',
      );

      const guards = new FirstPartyPageGuards(page);
      const failedRequests: string[] = [];

      page.on('requestfailed', req => failedRequests.push(req.url()));

      try {
        const cp = new ComparisonPage(page);
        await cp.goto(config.url);

        const criticalNetwork = failedRequests.filter(url => {
          try {
            const host = new URL(url).hostname.replace(/^www\./, '');
            if (host !== 'gambling.com') return false;
            if (url.includes('/cdn-cgi/rum')) return false;
            return true;
          } catch {
            return false;
          }
        });

        // Permanent suppressions (e.g. detectIncognito) are applied inside unexpectedPageErrors.
        // Opt-in ids below are for per-page known issues only.
        const allowlistIds = [...(config.knownPageErrorIds ?? [])];
        const consoleAllowlistIds = config.knownConsoleErrorIds ?? [];
        const uncaughtPageErrors = unexpectedPageErrors(guards.pageErrors, allowlistIds);
        const uncaughtConsoleErrors = unexpectedConsoleErrors(
          guards.firstPartyConsoleErrors,
          consoleAllowlistIds,
        );
        if (guards.pageErrors.length > uncaughtPageErrors.length) {
          test.info().annotations.push({
            type: 'known-issue',
            description: `Suppressed ${guards.pageErrors.length - uncaughtPageErrors.length} tracked pageerror(s)`,
          });
        }
        if (guards.firstPartyConsoleErrors.length > uncaughtConsoleErrors.length) {
          test.info().annotations.push({
            type: 'known-issue',
            description: `Suppressed ${guards.firstPartyConsoleErrors.length - uncaughtConsoleErrors.length} tracked console error(s): ${consoleAllowlistIds.join(', ')}`,
          });
        }
        expect(
          uncaughtPageErrors,
          'Unexpected uncaught page errors (known bugs filtered via config.knownPageErrorIds)',
        ).toEqual([]);
        expect(
          uncaughtConsoleErrors,
          'Unexpected first-party console errors (known bugs filtered via config.knownConsoleErrorIds)',
        ).toEqual([]);
        expect(criticalNetwork).toHaveLength(0);
      } finally {
        guards.detach();
      }
    });

    // ── Conditional tests (T9–T11) ────────────────────────────────────────────
    // These skip automatically for geos where the feature is absent.

    // T9 ─ @smoke ─ skip when hasRating: false or hasLazyRating: true ─────────
    // Reads rating from the details panel DOM without expanding when the markup is
    // present (legacy more-info-table, or refresh oplist-refresh-fact even while hidden).
    // Lazy-rendered pages that omit the panel until click are skipped via hasLazyRating.
    //
    // TODO: Lazy-rendered rating — full coverage requires click-to-expand.
    // Deferred to follow-up PR (PR #9 candidate) — would need to integrate
    // cookieBanner fixture and add expand interaction. Document in PR
    // description as known coverage gap.
    test(`${config.name} — @smoke @regression rating value is numeric and within range 0–10`, async ({ page }) => {
      test.skip(!config.hasRating, 'No numeric rating on this geo');
      test.skip(!!config.hasLazyRating, 'Rating panel is lazy-rendered — requires click-to-expand (deferred to PR #9)');
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      for (let i = 0; i < 5; i++) {
        const card = cp.nthCard(i);
        const ratingText =
          (await cp
            .detailAttributeValue(card, config.ratingLabel ?? 'Our Rating')
            .first()
            .textContent({ timeout: 5000 })) ?? '';
        const rating = parseFloat(ratingText.trim());
        expect(rating, `Card ${i} rating "${ratingText}"`).toBeGreaterThanOrEqual(0);
        expect(rating, `Card ${i} rating "${ratingText}"`).toBeLessThanOrEqual(10);
      }
    });

    // T10 ─ @smoke ─ skip when hasBadge: false ────────────────────────────────
    test(`${config.name} — @smoke @regression regulator badge wrapper is present on the page`, async ({ page }) => {
      test.skip(!config.hasBadge, 'No regulator badge on this geo');
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      // Legacy logo wrapper or refresh oplist GC geo-flag button.
      const badgeCount = await page
        .locator('div.gambling-comission-logo, button.oplist-refresh-geo-flag--gc')
        .count();
      expect(badgeCount).toBeGreaterThan(0);
    });

    // T11 ─ @smoke ─ universal ────────────────────────────────────────────────
    // Asserts at least one of the first 5 cards carries the expected age limit.
    // Individual operators sometimes substitute verbose bonus T&C copy in
    // span.terms-and-conditions instead of the standard "18+..." line, so a
    // per-card assertion produces false failures on IT and ES.
    test(`${config.name} — @smoke @regression at least one of the first 5 cards contains age limit ${config.ageLimit}`, async ({ page }) => {
      // US Casino skipped in CI — checks the first 5 cards; same op_list_region_* IP-geo
      // reduction (2–3 cards) as the T3 card-count skip. See T3.
      test.skip(config.name === 'US Casino', 'US Casino: checks the first 5 operator cards for the 21+ age limit, but the CI runner IP is geo-classified into a reduced operator-list region that server-renders only 2–3 cards (op_list_region_* cookies) — same CI/IP-geo root cause as the T3 card-count skip in this file and PR #109/#111, unrelated to VWO. BACKLOG (design-level, not just unblock-CI): make this geo-aware rather than a permanent skip. Re-enable once the test is made geo-aware or CI geo exclusion is sorted with the site team.');
      const cp = new ComparisonPage(page);
      await cp.goto(config.url);
      const matches: string[] = [];
      const checkUpTo = Math.min(await cp.cards.count(), 5);
      for (let i = 0; i < checkUpTo; i++) {
        // timeout: 0 — missing terms must not burn the full test timeout per card (seen as 60s flakes
        // when geos moved to oplist-refresh before the dual terms locator landed).
        const text =
          (await cp.termsText(cp.nthCard(i)).textContent({ timeout: 0 }).catch(() => '')) ?? '';
        if (text.includes(config.ageLimit)) matches.push(text);
      }
      expect(
        matches.length,
        `Expected at least one of the first ${checkUpTo} cards to include "${config.ageLimit}" in terms`,
      ).toBeGreaterThan(0);
    });

  });
}
