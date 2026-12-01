import { test, expect } from '../../fixtures/test';
import type { Page } from '@playwright/test';
import { ReviewPage } from '../../pages/ReviewPage';
import { dismissAgeGateForGeo } from '../../fixtures/ageGate';

// NZ deliberately excluded: Bet365 has no published Casino or Betting review for the NZ market —
// every /nz/online-casinos/bet365 (and /nz/betting-sites/bet365) variant soft-redirects to a generic
// category hub page (200 OK, no bet365-specific content), confirmed live 2026-11-27. That's why
// `.pros-and-cons-table-component` and the rating widget never render for NZ: there's no review page
// behind that URL to find them on, not a flaky locator or a slow-loading bug. Other NZ casino reviews
// do exist (e.g. william-hill renders fine), so this is operator-specific editorial content, not a
// market-wide gap. If GDC ever publishes a Bet365 NZ review, 'nz' can be re-added here.
const PROS_CONS_GEOS = ['ie', 'nl'];
// GR (Greece) removed 2026-12-01: GDC decommissioned the Greek market entirely
// (GDCU-9544, Highest-priority hotfix) — gambling.com/gr no longer exists.
const RATING_GEOS = ['uk', 'ie', 'us', 'nl'];

// Clear the geo overlays that otherwise bake into a capture. Order matters: dismiss the age gate
// FIRST (on gated geos like NL it sits on top of everything else), THEN clear the CookieYes banner.
async function clearOverlays(page: Page, geo: string): Promise<void> {
  await page.waitForLoadState('load');
  // Hard age gate (NL 24+): accept + wait for it to vanish. Locale-aware (AGE_VERIFICATION_GEOS).
  await dismissAgeGateForGeo(page, geo);
  // Remove the CookieYes consent banner outright. Dismissing it by button text is locale-fragile —
  // the shared acceptCookiesIfShown matches the English "Accept All" only and no-oped on the Dutch
  // "Alles accepteren", baking the banner into the NL baselines. The banner is a fixed overlay (not
  // in flow), so removing it doesn't reflow the content under test; it's simply gone in the baseline
  // and every future run — deterministic and locale-proof.
  await page
    .locator('.cky-consent-container, .cky-banner-bottom')
    .evaluateAll((els) => els.forEach((el) => el.remove()))
    .catch(() => {});
}

test.describe('Review Pages Visual Regression', () => {
  for (const geo of PROS_CONS_GEOS) {
    test(`@visual ${geo} bet365 pros-cons matches snapshot`, async ({ page }) => {
      const reviewPage = new ReviewPage(page);
      const response = await reviewPage.gotoUrl(`https://www.gambling.com/${geo}/online-casinos/bet365`);
      expect(response?.ok()).toBeTruthy();
      await clearOverlays(page, geo);
      await expect(page.locator('.pros-and-cons-table-component').first()).toHaveScreenshot(`review-${geo}-pros-cons.png`, {
        maxDiffPixelRatio: 0.04,
      });
    });
  }

  for (const geo of RATING_GEOS) {
    test(`@visual ${geo} bet365 rating matches snapshot`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'visual-chromium-android' || testInfo.project.name === 'visual-webkit-ios', 'rating hidden on mobile viewports');
      const reviewPage = new ReviewPage(page);
      const response = await reviewPage.gotoUrl(`https://www.gambling.com/${geo}/online-casinos/bet365`);
      expect(response?.ok()).toBeTruthy();
      await clearOverlays(page, geo);
      // The rating card's last row, "Casino Payout Percentage", is only intermittently present — its
      // absence is the 325x334 → 325x260 (-74px) dimension mismatch that hard-fails before pixels are
      // ever compared — and the "Our Rating" score drifts (e.g. 8.5 → 8.6). Pin the card to its stable
      // 4-row height so the payout row (the last row, exactly the +74px) is cropped and cannot change
      // the captured dimensions, and mask the volatile Our Rating score. The remaining three rows
      // (casino games / jackpot slots / live games) are stable.
      await page.addStyleTag({
        content: 'div[class*="bg-gdc-gray-200"]{height:260px !important;max-height:260px !important;overflow:hidden !important;}',
      });
      await expect(reviewPage.ratingContainer).toHaveScreenshot(`review-${geo}-rating.png`, {
        mask: [reviewPage.ratingScore],
        maxDiffPixelRatio: 0.04,
      });
    });
  }
});
