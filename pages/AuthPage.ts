import { type Locator, type Page } from '@playwright/test';
import { acceptCookiesIfShown } from '../fixtures/acceptCookies';
import { acceptRegionPromptIfVisible, registerRegionPromptHandler } from '../fixtures/regionPrompt';

export const SIGN_IN_USER = {
    email: 'testpot209@gmail.com',
    password: 'MyTest123!',
};

export const VALID_PASSWORD = 'MyTest123!';

export const WEAK_PASSWORDS = {
    tooShort: 'Ab1!',
    noUppercase: 'mytest123!',
    noNumber: 'MyTestPass!',
    noSpecial: 'MyTest1234',
};

/** Gmail plus-addressing so registrations aren't rejected as reserved/disposable domains. */
// No "+" alias: since the Rewards V2 sign-up relaunch (GDCU-9509, live 2026-11-10) Step 1 rejects ANY
// address containing "+" ("Please enter a valid email address"; live-verified 2026-11-11 with
// +gmail/+outlook/+example.com addresses, while the same address without "+" reaches Step 2), so every
// sign-up test stalled at Step 1. Reported as a site bug: "+" addresses are valid. Gmail ignores dots,
// so a dotted alias still delivers to the testpot209 inbox like the "+" one did.
// Rewards V2 is live only for GB/IE/CA visitors (CA: ON/AB); the site decides by the visitor's country
// as it sees it (getIpConfig().ipcountry, the same value its market-redirect script uses).
export const REWARDS_V2_COUNTRIES = ['GB', 'IE', 'CA'];

export const NON_REWARDS_VISITOR_SKIP_REASON =
  'Visitor is outside the Rewards V2 countries (GB/IE/CA), so the site serves the plain sign-up/account experience: the sign-up modal has no "Welcome Rewards" header and no "Step N of 2" indicator, sign-up finishes without the "You\'re in!" Rewards success screen, and the signed-in profile dropdown has no "Go to Rewards" link. CI\'s GitHub runners are US (getIpConfig().ipcountry = "US"), so these Rewards-flow tests skip in CI and run for real from GB/IE/CA IPs (the office is seen as IE). Confirmed 2026-11-11 from the CI failure screenshots of run 43004662257 (same fresh browser profile, same / page, all 3 browsers; only the IP differs from local runs). Not a cookie-banner overlap: the banner sits below the modal. Same root cause as the Rewards dashboard /us bounce in rewards.spec.ts.';

export function generateTestEmail(): string {
    return `testpot209.gctest${Date.now()}@gmail.com`;
}

export class AuthPage {
    readonly page: Page;

    // Header (scoped to fixed global nav so we don't hit duplicate CTAs inside dialogs)
    readonly headerSignUpBtn: Locator;
    readonly headerSignInBtn: Locator;
    /** Nav avatar after login (same element as `userAvatar`). */
    readonly profileAvatar: Locator;
    readonly userAvatar: Locator;

    // Auth modal core (`#signup-modal` is stable; inner view swaps between auth steps and logged-in menu)
    readonly signupModal: Locator;
    readonly modal: Locator;
    readonly modalCloseBtn: Locator;
    readonly modalBackBtn: Locator;
    readonly stepIndicator: Locator;

    // Step 1 buttons / links
    readonly continueWithGoogleBtn: Locator;
    readonly continueWithEmailBtn: Locator;
    /** Returning-user flow (after Google or recognized session): passwordless sign-in shell */
    readonly continueWithDifferentAccountBtn: Locator;
    readonly welcomeBackHeading: Locator;
    readonly lastSignedInWithGoogleHint: Locator;
    readonly signInLink: Locator;
    readonly signUpLink: Locator;

    // Sign up form (step 1 — details; step 2 — consent checkboxes)
    readonly fullNameInput: Locator;
    readonly emailInput: Locator;
    readonly passwordInput: Locator;
    readonly passwordToggle: Locator;
    readonly ruleLength: Locator;
    readonly ruleUpperLower: Locator;
    readonly ruleNumber: Locator;
    readonly ruleSpecialChar: Locator;
    readonly letsGoBtn: Locator;

    // Consent step (step 2 of 2)
    readonly almostThereHeading: Locator;
    /** Waits for the mandatory age checkbox on the consent step. */
    readonly stepThreeReady: Locator;
    readonly ageConfirmCheckbox: Locator;
    readonly marketingCheckbox: Locator;
    /** Primary signup submit CTA (`Let's Go`); kept as `imInBtn` for older specs. */
    readonly imInBtn: Locator;

    // Sign in (email)
    readonly signInEmailInput: Locator;
    readonly signInPasswordInput: Locator;
    readonly signInSubmitBtn: Locator;
    readonly forgotPasswordLink: Locator;

    // Sign up success ("You're in!") — modal stays open until profile or continue
    readonly successHeading: Locator;
    readonly successSubtext: Locator;
    readonly completeProfileBtn: Locator;
    readonly continueToSiteLink: Locator;

    // Profile menu (avatar in nav)
    readonly profileDropdown: Locator;
    readonly profileDropdownHeading: Locator;
    readonly manageAccountLink: Locator;
    readonly goToRewardsLink: Locator;
    readonly signOutBtn: Locator;

    constructor(page: Page) {
        this.page = page;

        this.headerSignUpBtn = page.locator('#gdc-signup-text');
        // Top-nav Sign In (scoped to `nav` so we don't match in-modal “Sign In”).
        // Role+text match — desktop may hide this; mobile uses the burger CTA instead.
        this.headerSignInBtn = page.locator('nav').first().getByRole('button', { name: /sign\s*in/i })
            .or(page.locator('nav').first().getByRole('link', { name: /sign\s*in/i }));
        /** Post–sign-in initials chip in the global nav (prod: `#logged-in-user-icon`). */
        this.profileAvatar = page.locator('nav').first().locator('#logged-in-user-icon');
        this.userAvatar = this.profileAvatar;

        this.signupModal = page.locator('#signup-modal');
        this.modal = this.signupModal;
        this.modalCloseBtn = this.signupModal.locator(
            'button[aria-label*="close" i], [data-testid*="close" i], button:has-text("×")'
        ).first();
        this.modalBackBtn = this.modal.getByRole('button', { name: /back/i }).first();
        this.stepIndicator = this.modal.getByText(/\bStep\s+\d+\s+of\s+\d+\b/i).first();

        this.continueWithGoogleBtn = this.modal.getByRole('button', { name: /continue with google/i }).first();
        this.continueWithEmailBtn = this.modal.getByRole('button', { name: /continue with email/i }).first();
        this.continueWithDifferentAccountBtn = this.modal
            .getByRole('button', { name: /continue with a different account/i })
            .first();
        this.welcomeBackHeading = this.modal.getByText(/Welcome back/i).first();
        this.lastSignedInWithGoogleHint = this.modal.getByText(/You last signed in with Google/i).first();
        // Sign In may render as a link or button; after recent auth UI changes it is
        // sometimes outside #signup-modal, so fall back to a page-level control.
        this.signInLink = this.modal
            .getByRole('link', { name: /^sign in$/i })
            .or(this.modal.getByRole('button', { name: /^sign in$/i }))
            .or(page.getByRole('button', { name: /^sign in$/i }))
            .or(page.getByRole('link', { name: /^sign in$/i }))
            .first();
        this.signUpLink = this.modal
            .getByRole('link', { name: /^sign up$/i })
            .or(this.modal.getByRole('button', { name: /^sign up$/i }))
            .first();

        this.fullNameInput = this.modal.locator('#signup-name');
        this.emailInput = this.modal.locator('#signup-email');
        this.passwordInput = this.modal.locator('#signup-password');
        this.passwordToggle = this.modal
            .locator('#signup-password')
            .locator('xpath=../following-sibling::button')
            .first();

        this.ruleLength = this.modal.getByText(/8\s*[–-]\s*25\s*characters/i);
        this.ruleUpperLower = this.modal.getByText(/upper\s+and\s+lowercase\s+letters/i);
        this.ruleNumber = this.modal.getByText(/1\s+or\s+more\s+numbers/i);
        this.ruleSpecialChar = this.modal.getByText(/special\s+character/i);
        this.letsGoBtn = this.modal.locator('#supabase-signup-details-button');

        // Live 2026-11-11: Step 2 no longer shows an "Almost there!" heading (no headings at all), from the
        // header on /, /ie and /uk and from the form embedded on /rewards. Kept only as an alternative:
        // stepThreeReady is satisfied by the age checkbox alone.
        this.almostThereHeading = this.modal.getByRole('heading', { name: /almost there/i });
        // Live 2026-11-11 the checkbox is still #age-confirm-inline, labelled "I confirm I am over 18 years
        // old *". The label regex also accepts the "I confirm I am 18+" wording reported for the GDCU-9509
        // relaunch (not seen on production yet), in case the id changes with it. No stable
        // data-testid / gdc_* key exists on the Step 2 markup to match instead.
        this.ageConfirmCheckbox = this.modal
            .locator('#age-confirm-inline')
            .or(this.modal.getByRole('checkbox', { name: /confirm i am (over 18 years old|18\+)/i }))
            .first();
        this.stepThreeReady = this.almostThereHeading.or(this.ageConfirmCheckbox);
        this.marketingCheckbox = this.modal
            .locator('#marketing-consent-inline')
            .or(this.modal.getByRole('checkbox', { name: /receive emails|marketing|offers/i }))
            .first();
        this.imInBtn = this.letsGoBtn;

        this.signInEmailInput = this.modal.locator('#signin-email');
        this.signInPasswordInput = this.modal.locator('#signin-password');
        this.signInSubmitBtn = this.modal.locator('form:has(#signin-email)').getByRole('button', { name: /^sign in$/i });
        this.forgotPasswordLink = this.modal.getByRole('button', { name: /forgot password/i }).first();

        this.successHeading = this.modal.getByText(/you're in/i).first();
        this.successSubtext = this.modal.getByText(/successfully created your account/i).first();
        this.completeProfileBtn = this.modal
            .getByRole('button', { name: /complete your profile/i })
            .or(this.modal.getByRole('link', { name: /complete your profile/i }))
            .first();
        this.continueToSiteLink = this.modal
            .getByRole('button', { name: /continue to site/i })
            .or(this.modal.getByRole('link', { name: /continue to site/i }))
            .first();

        /** Logged-in account menu reuses `#signup-modal` with `user-logged-in` (see `modal-authentication-content`). */
        this.profileDropdown = page.locator('#signup-modal.user-logged-in');
        this.profileDropdownHeading = this.profileDropdown.getByText(/hello/i).first();
        this.manageAccountLink = this.profileDropdown.getByText(/^manage your account$/i).first();
        this.goToRewardsLink = this.profileDropdown.getByText(/go to rewards/i).first();
        this.signOutBtn = this.profileDropdown.getByRole('button', { name: /sign out/i }).first();
    }

    async goto(): Promise<void> {
        await registerRegionPromptHandler(this.page);
        await this.page.goto('/');
        await acceptCookiesIfShown(this.page, 3000);
    }

    /** Opens Sign In — prefer header CTA when visible, else Sign Up → in-modal Sign In. */
    async openSignInFromHeader(): Promise<void> {
        await acceptRegionPromptIfVisible(this.page);

        // If a prior session is still active, end it first — otherwise Sign In is unavailable.
        if (await this.profileAvatar.isVisible().catch(() => false)) {
            await this.signOut();
            await this.headerSignUpBtn.waitFor({ state: 'visible', timeout: 15000 });
        }

        if (await this.headerSignInBtn.isVisible().catch(() => false)) {
            try {
                await this.headerSignInBtn.click({ timeout: 8000, force: true });
            } catch {
                await this.headerSignInBtn.evaluate((node: HTMLElement) => node.click());
            }
            await this.signupModal.waitFor({ state: 'visible', timeout: 10000 });
            return;
        }

        await this.openSignUpModal();
        // Prefer an in-modal control; Sign In may be a link/button or plain text control.
        const inModalSignIn = this.signupModal
            .getByRole('button', { name: /^sign in$/i })
            .or(this.signupModal.getByRole('link', { name: /^sign in$/i }))
            .or(this.signupModal.getByText(/^sign in$/i));
        if (await inModalSignIn.first().isVisible({ timeout: 5000 }).catch(() => false)) {
            await inModalSignIn.first().click();
        } else {
            await this.page
                .getByRole('button', { name: /^sign in$/i })
                .or(this.page.getByRole('link', { name: /^sign in$/i }))
                .or(this.page.getByText(/^sign in$/i))
                .last()
                .click({ timeout: 10000 });
        }
        await this.signupModal.waitFor({ state: 'visible', timeout: 10000 });
    }

    async openSignUpModal(): Promise<void> {
        if (await this.signupModal.isVisible().catch(() => false)) return;

        await acceptRegionPromptIfVisible(this.page);

        // Prefer a *visible* header trigger. Do not `.first()` bare
        // `[data-custom-open-supabase]` — the closed mobile-drawer CTA is first in the DOM
        // and hidden on desktop, so that click never opens the modal (60s timeouts).
        const headerTrigger = this.page
            .locator('#authentication-trigger, #gdc-signup-text')
            .locator('visible=true')
            .first();
        const visibleDrawerCta = this.page
            .locator('details[data-mnav-drawer] button[data-nav-auth-cta], details[data-mnav-drawer] button[data-custom-open-supabase="modal-authentication"]')
            .locator('visible=true')
            .first();
        const anyVisibleAuthCta = this.page
            .locator('[data-custom-open-supabase="modal-authentication"]')
            .locator('visible=true')
            .first();

        if (await headerTrigger.isVisible().catch(() => false)) {
            try {
                await headerTrigger.click({ timeout: 8000, force: true });
            } catch {
                await headerTrigger.evaluate((node: HTMLElement) => node.click());
            }
        } else if (await visibleDrawerCta.isVisible().catch(() => false)) {
            await visibleDrawerCta.click({ timeout: 8000 });
        } else if (await anyVisibleAuthCta.isVisible().catch(() => false)) {
            try {
                await anyVisibleAuthCta.click({ timeout: 8000, force: true });
            } catch {
                await anyVisibleAuthCta.evaluate((node: HTMLElement) => node.click());
            }
        } else {
            // Mobile: header Sign Up is `hidden sm:block` — open the mnav drawer CTA, or call handleSignUp.
            const menuToggle = this.page
                .locator('summary.mnav-toggle, summary[aria-label*="Open main menu" i]')
                .first();
            if (await menuToggle.isVisible().catch(() => false)) {
                await menuToggle.click();
                await this.page
                    .locator('details[data-mnav-drawer][open] button[data-nav-auth-cta]')
                    .click({ timeout: 8000 });
            } else {
                await this.page.evaluate(() => {
                    const fn = (window as unknown as { handleSignUp?: () => void }).handleSignUp;
                    fn?.();
                });
            }
        }
        await this.signupModal.waitFor({ state: 'visible', timeout: 10000 });
    }

    async openSignInModal(): Promise<void> {
        if (await this.modal.locator('#signin-email').isVisible().catch(() => false)) return;

        if (await this.modal.getByText(/Welcome back/i).isVisible().catch(() => false)) return;

        if (
            (await this.modal.getByText(/sign in to your account/i).isVisible().catch(() => false)) &&
            (await this.continueWithEmailBtn.isVisible().catch(() => false))
        ) {
            return;
        }

        if (await this.signupModal.isVisible().catch(() => false)) {
            if (await this.signInLink.isVisible().catch(() => false)) {
                await this.signInLink.click();
                await this.signupModal.waitFor({ state: 'visible', timeout: 10000 });
                return;
            }
        }

        await this.openSignInFromHeader();
        await this.signupModal.waitFor({ state: 'visible', timeout: 10000 });
    }

    /** Rewards signup step 1 already shows the email form — no "Continue with Email" on this view. */
    async ensureSignUpFormVisible(): Promise<void> {
        await this.fullNameInput.waitFor({ state: 'visible', timeout: 10000 });
    }

    async fillSignUpForm(fullName: string, email: string, password: string, advance = true): Promise<void> {
        await this.ensureSignUpFormVisible();
        await this.fullNameInput.fill(fullName);
        await this.emailInput.fill(email);
        await this.passwordInput.fill(password);
        if (advance) {
            await this.letsGoBtn.click();
        }
    }

    async signUp(fullName: string, email: string, password: string): Promise<void> {
        await this.openSignUpModal();
        await this.fillSignUpForm(fullName, email, password);
        await this.stepThreeReady.waitFor({ state: 'visible', timeout: 15000 });
        await this.ageConfirmCheckbox.check({ force: true });
        await this.letsGoBtn.click();
    }

    async signIn(email: string, password: string): Promise<void> {
        await this.openSignInModal();
        if (await this.continueWithEmailBtn.isVisible().catch(() => false)) {
            await this.continueWithEmailBtn.click();
        }
        await this.signInEmailInput.fill(email);
        await this.signInPasswordInput.fill(password);
        await this.signInSubmitBtn.click();
        await this.dismissSignupModalIfOpen();
    }

    /** After `signIn`, prod may leave `#signup-modal` open — close so profile UI is usable. */
    async dismissSignupModalIfOpen(): Promise<void> {
        if (!(await this.signupModal.isVisible().catch(() => false))) return;
        if (await this.modalCloseBtn.isVisible().catch(() => false)) {
            await this.modalCloseBtn.click({ timeout: 5000 }).catch(() => { });
        } else {
            await this.page.keyboard.press('Escape');
        }
        const closed = await this.signupModal.waitFor({ state: 'hidden', timeout: 8000 }).then(() => true).catch(() => false);
        if (closed) return;
        // Neither a close click nor Escape dismissed the modal — prod sometimes leaves #signup-modal mounted in its post-sign-in state with no close control that matches, but the session cookie is already set, so reload to pick up the authenticated state (confirmed live: a fresh load when already signed in renders the gate correctly hidden).
        await this.page.reload({ waitUntil: 'domcontentloaded' });
        await this.signupModal.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => { });
    }

    /** Opens the profile dropdown by clicking the avatar in the nav bar. */
    /** The visitor's country as the site sees it (getIpConfig().ipcountry), or undefined if unavailable. */
    async visitorCountry(): Promise<string | undefined> {
        return this.page
            .evaluate(() => {
                const w = window as unknown as { getIpConfig?: () => { ipcountry?: string } };
                return w.getIpConfig?.()?.ipcountry?.toUpperCase();
            })
            .catch(() => undefined);
    }

    async openProfileDropdown(): Promise<void> {
        await this.profileAvatar.waitFor({ state: 'visible', timeout: 20_000 });
        await this.profileAvatar.click();
        await this.profileDropdown.waitFor({ state: 'visible', timeout: 12_000 });
    }

    /** Ends session via UI (prefer when cookie-clear would drop returning-user hints you need to keep). */
    async signOut(): Promise<void> {
        const logout = this.page.locator('#supabase-logout-button');
        await logout.waitFor({ state: 'attached', timeout: 20000 });

        // Button lives in the profile dropdown — open it if Sign Out is not already visible.
        if (!(await logout.isVisible().catch(() => false))) {
            await this.openProfileDropdown();
        }

        const visibleSignOut = this.profileDropdown
            .getByRole('button', { name: /sign out/i })
            .or(this.profileDropdown.getByRole('link', { name: /sign out/i }))
            .or(logout);
        await visibleSignOut.first().click({ timeout: 10000 });
        await logout.waitFor({ state: 'detached', timeout: 20000 }).catch(() => { });
        await this.headerSignUpBtn.waitFor({ state: 'visible', timeout: 15000 }).catch(() => { });
    }
}
