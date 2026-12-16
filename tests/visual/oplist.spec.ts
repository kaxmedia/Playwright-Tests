import { test, expect } from '../../fixtures/test';
import { dismissAgeGateForGeo } from '../../fixtures/ageGate';
import { dismissComplianceDialogIfShown } from '../../fixtures/complianceDialog';
import { CLIP_HEIGHTS } from './clip-heights.generated';

const GEOS = [
  { path: '/',      name: 'root' },
  { path: '/at',    name: 'at' },
  // /au removed -- confirmed live, 2026-12-16 (GDCU-9562, hotfix): GDC discontinued commercial
  // activities in Australia; /au and /au/* now redirect to the global homepage, so there's no
  // operator list to capture either.
  { path: '/be',    name: 'be' },
  { path: '/be/fr', name: 'be-fr' },
  // /br removed -- confirmed live, 2026-09-29: the Brazil homepage is now a genuine "Page Not
  // Found" 404 (a real site change, not transient), so there's no operator list to capture either.
  { path: '/ca',    name: 'ca' },
  { path: '/ca/fr', name: 'ca-fr' },
  { path: '/de',    name: 'de' },
  { path: '/dk',    name: 'dk' },
  { path: '/es',    name: 'es' },
  // GR (Greece) removed 2026-12-01: GDC decommissioned the Greek market entirely
  // (GDCU-9544, Highest-priority hotfix) — gambling.com/gr no longer exists.
  { path: '/ie',    name: 'ie' },
  { path: '/in',    name: 'in' },
  { path: '/is',    name: 'is' },
  { path: '/is/en', name: 'is-en' },
  { path: '/it',    name: 'it' },
  { path: '/mx',    name: 'mx' },
  { path: '/nl',    name: 'nl' },
  { path: '/no',    name: 'no' },
  { path: '/nz',    name: 'nz' },
  { path: '/pe',    name: 'pe' },
  { path: '/ro',    name: 'ro' },
  { path: '/se',    name: 'se' },
  { path: '/uk',    name: 'uk' },
  { path: '/us',    name: 'us' },
];

const OPLIST_MASKS = [
  '.operator-column-bonus-v2',
  '.promo-code',
  'span.progress-number',
  'div.primary-list-item-payment-methods',
  '.operator-established-year-v2',
  'div.cky-banner-bottom',
];

// Fast-rotating geo/project combos confirmed in PR #130's verification run (30027521016): the
// top-3 operator lineup rotates between baseline capture and comparison, producing pixel-only
// diffs with zero dimension mismatches — content rotation, not a rendering bug — same family as
// the us / root(webkit-ios) skips below.
const ROTATION_SKIP_REASON = 'oplist top-3 operator lineup rotates between capture and verify (pixel-only diff, no dimension mismatch — PR #130 run 30027521016); tracked for Sprint 4 strategy review';

for (const geo of GEOS) {
  test(`@visual gambling.com ${geo.path} oplist renders deterministically`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'visual-chromium-android', 'chromium-android masking incomplete on oplist — Pixel 7 DOM differs from desktop/iOS; revisit after Android selector recon');
    test.skip(geo.name === 'us', '/us oplist content rotates faster than the ~25 min test cycle between capture and verify - tracked for Sprint 4 strategy review');
    test.skip(geo.name === 'root' && testInfo.project.name === 'visual-webkit-ios', 'webkit-ios oplist root rotates faster than the ~25 min test cycle (4 consecutive runs failing) - tracked for Sprint 4 strategy review');
    // Newly-confirmed fast-rotating combos from PR #130 run 30027521016 (see ROTATION_SKIP_REASON):
    test.skip(geo.name === 'root' && ['visual-chromium-desktop', 'visual-webkit-desktop'].includes(testInfo.project.name), ROTATION_SKIP_REASON);
    test.skip(geo.name === 'is-en' && ['visual-webkit-ios', 'visual-webkit-desktop'].includes(testInfo.project.name), ROTATION_SKIP_REASON);
    test.skip(geo.name === 'no' && ['visual-chromium-desktop', 'visual-webkit-desktop', 'visual-webkit-ios'].includes(testInfo.project.name), ROTATION_SKIP_REASON);
    test.skip(geo.name === 'in' && testInfo.project.name === 'visual-webkit-ios', ROTATION_SKIP_REASON);
    // CI-region age-gate hold-out: on the CI datacenter IP (unmapped "GX" region — same family as
    // #109/#111/#112/#114/#117) the NL age gate ("Hoe oud bent u?") doesn't clear before capture on
    // webkit-ios specifically, leaving the modal over the list. Confirmed a CI-environment
    // interaction, NOT a code defect: the dismissal (dismissAgeGateForGeo) reproduces correctly on a
    // real webkit-iPhone locally and passes on every sibling combo (chromium nl, webkit-desktop nl,
    // webkit-ios es). Skip just this one combo rather than weaken the check.
    test.skip(geo.name === 'nl' && testInfo.project.name === 'visual-webkit-ios', 'NL age gate does not clear before capture on webkit-ios under the CI "GX"-region datacenter IP (CI-environment, not a code defect — dismissal verified locally on real webkit-iPhone; see #109/#111/#112/#114/#117 family)');
    // 2026-09-24: /be/fr was serving a broken English fallback (html lang="en", English h1/body
        // under a correctly-localized French title) -- dev-confirmed bug, fixed same day. Re-verified
        // live after the fix: the page now renders correctly in French, but the operator quick-pick
        // section is STILL absent (0 qp__ elements) -- distinct from the now-resolved language bug.
        // /be (Dutch-community) has the section; /be/fr (French-community) genuinely doesn't, most
        // likely a Belgian regulatory distinction between the two community gambling regulators.
        test.skip(geo.name === 'be-fr', "Belgium French-language page (/be/fr) doesn't render an operator quick-pick list -- confirmed live both before and after an unrelated language-rendering bug was fixed, so this is a real content difference from /be, not a test defect");
    await page.goto(geo.path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('load');
    // Deterministically dismiss the age gate on gated geos (nl, es) BEFORE capturing — otherwise
    // the "Hoe oud bent u?" / "¿Eres mayor de edad?" modal overlays the cards and the baseline is
    // non-deterministic. Waits for the modal, accepts (webkit-hardened), waits for it gone. No-op
    // on non-gated geos.
    await dismissAgeGateForGeo(page, geo.name);
    // GDCU-9469 (2026-11-27): on a fresh CI browser context, the ES "responsible gambling"
    // compliance popup (div.es-cp) renders right after the age gate clears and sits full-viewport
    // above everything -- confirmed live as the cause of the /es and /es-oplist visual regression
    // failures on run #687 (~71% pixel diff, deterministic across all 3 retries: the popup, not
    // genuine content drift). No-op on every other geo/on repeat visits in the same context.
    await dismissComplianceDialogIfShown(page);
    await page.addStyleTag({
      content: '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; transition-delay: 0s !important; }',
    });
    // Pin the operator list to a FIXED per-(geo,project) height (cropping overflow) so the
    // captured ELEMENT has constant dimensions — the systemic ±1px sub-pixel height jitter can't
    // change an explicitly-set box height, and Playwright hard-fails on any dimension diff.
    // Screenshot the element (NOT page+clip): stabilization stays scoped to the list, which
    // settles quickly; a page-level clip screenshot waits for the whole live page to stabilize,
    // which it never does → 30s capture timeouts. The fixed height also crops the 4th+ cards,
    // leaving exactly the top 3. maxDiffPixelRatio still covers legitimate content differences.
    const oplistHeight = CLIP_HEIGHTS.oplist[`${geo.name}|${testInfo.project.name}`];
    if (oplistHeight === undefined) throw new Error(`No clip height for oplist ${geo.name}|${testInfo.project.name} — re-run generate-clip-heights.mjs`);
    await page.addStyleTag({
                  content: `ul.operator-list { height: ${oplistHeight}px !important; max-height: ${oplistHeight}px !important; overflow: hidden !important; }`,
    });
            await expect(page.locator('ul.operator-list').first()).toHaveScreenshot(`oplist-${geo.name}.png`, {
      threshold: 0,
      maxDiffPixelRatio: 0.13,
      timeout: 30000,
      mask: OPLIST_MASKS.map(s => page.locator(s)),
    });
  });
}
