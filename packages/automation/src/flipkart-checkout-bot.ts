import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import {
  Account,
  Card,
  Coupon,
  GiftCard,
  OrderRun,
  OrderRunStatus,
  PaymentOption,
  prisma,
} from '@flipkart/database';
import { decryptCard, decryptGiftCard } from './crypto';
import { otpSessionManager } from './otp-session-manager';
import { isOtpPlatformConfigured } from './otp-platform-client';
import { isInstamailWebmailConfigured } from './instamail-otp-client';
import { decryptAccountPassword } from './crypto';
import { bankOfferSessionManager, type BankOfferOption } from './bank-offer-session-manager';
import {
  isDemoAtProductPage,
  runProductPageDemoRecording,
  DemoRecordingCompleteError,
  getDemoLogFile,
} from './demo-helpers';

chromium.use(StealthPlugin());

export interface BotCallbacks {
  onStatusChange: (status: OrderRunStatus, meta?: Record<string, unknown>) => Promise<void>;
  onNotification: (type: string, title: string, message: string) => Promise<void>;
}

export interface OrderRunContext {
  run: OrderRun & {
    card: Card | null;
    giftCard: GiftCard | null;
    accounts: { account: Account }[];
  };
  account: Account;
  coupon: Coupon | null;
}

const CAPTCHA_SELECTORS = [
  'iframe[src*="recaptcha"]',
  'iframe[src*="hcaptcha"]',
  '#captcha',
  '[class*="captcha"]',
  'text=Verify you are human',
];

const ADD_TO_CART_SELECTORS = [
  "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADD TO CART')]",
  "xpath=//button[contains(., 'ADD TO CART')]",
  'button:has-text("ADD TO CART")',
  'button:has-text("Add to cart")',
  'text=ADD TO CART',
  'text=Add to cart',
];

const BUY_NOW_SELECTORS = [
  "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'BUY NOW')]",
  "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'BUY AT')]",
  'button:has-text(/buy now/i)',
  'button:has-text(/buy at ₹/i)',
  'button:has-text(/buy at/i)',
  "[role='button']:has-text(/buy at ₹/i)",
  "xpath=//*[self::button or @role='button'][contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'BUY NOW')]",
  "xpath=//*[self::button or @role='button'][contains(., 'Buy at ₹')]",
  'text=/Buy now at/i',
  'text=/Buy at ₹/i',
  'text=Buy Now',
];

const POST_LOGIN_LANDING_URL = 'https://www.flipkart.com/account/addresses';

export class FlipkartCheckoutBot {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  /** URL to restore when bot lands on help centre / other trap pages. */
  private recoveryUrl = 'https://www.flipkart.com';
  private navRecovering = false;
  private readonly onFrameNavigated = (frame: { url: () => string; page: () => { mainFrame: () => unknown } | null }): void => {
    const page = this.page;
    if (!page || frame.page() !== page || frame !== page.mainFrame() || this.navRecovering) return;
    const url = frame.url();
    if (!this.isBlockedFlipkartPage(url)) return;
    this.navRecovering = true;
    console.warn(`[checkout-bot] Navigation guard — blocked ${url.slice(0, 90)}`);
    void page
      .goto(this.recoveryUrl, { waitUntil: 'domcontentloaded', timeout: 45000 })
      .catch(() => {})
      .finally(() => {
        this.navRecovering = false;
      });
  };

  constructor(private readonly callbacks: BotCallbacks) {}

  private setRecoveryUrl(url: string): void {
    this.recoveryUrl = url;
  }

  private attachNavigationGuard(): void {
    const page = this.page;
    if (!page) return;
    page.off('framenavigated', this.onFrameNavigated);
    page.on('framenavigated', this.onFrameNavigated);
  }

  private async randomDelay(minMs = 30, maxMs = 150): Promise<void> {
    const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
    await this.page?.waitForTimeout(ms);
  }

  private async fastFill(selectors: string | string[], text: string): Promise<void> {
    const page = this.page!;
    const list = Array.isArray(selectors) ? selectors : [selectors];
    for (const selector of list) {
      try {
        const loc = page.locator(selector).first();
        await loc.waitFor({ state: 'visible', timeout: 8000 });
        await loc.click({ timeout: 3000 });
        await loc.fill(text);
        return;
      } catch {
        // try next selector
      }
    }
    throw new Error(`Could not fill field: ${list[0]}`);
  }

  private async dismissPopups(skipEscape = false): Promise<void> {
    const page = this.page!;
    const closers = [
      'button:has-text("✕")',
      '[class*="close"]',
      'text=Not now',
      'text=Skip',
      'text=No thanks',
      'text=Maybe later',
      'text=Close',
    ];
    for (const sel of closers) {
      await page.locator(sel).first().click({ timeout: 800 }).catch(() => {});
    }
    if (!skipEscape) {
      await page.keyboard.press('Escape').catch(() => {});
    }
  }

  /** Click the first visible, safe selector (never footer/help links). */
  private async clickFirst(selectors: string[], timeout = 4000): Promise<boolean> {
    const page = this.page!;
    for (const sel of selectors) {
      try {
        const loc = page.locator(`main ${sel}, form ${sel}, [class*="buy-box"] ${sel}, ${sel}`).first();
        if (!(await loc.isVisible({ timeout: 600 }))) continue;

        const unsafe = await loc
          .evaluate((el) => {
            if (el.closest('footer, header nav, [class*="footer" i], [class*="Footer" i]')) return true;
            const a = el.closest('a') ?? (el.tagName === 'A' ? el : null);
            const href = a?.getAttribute('href') ?? '';
            return /helpcentre|\/help\//i.test(href);
          })
          .catch(() => false);
        if (unsafe) continue;

        await loc.click({ timeout });
        if (this.isBlockedFlipkartPage(page.url())) {
          await page.goBack({ timeout: 3000, waitUntil: 'domcontentloaded' }).catch(() => {});
          continue;
        }
        return true;
      } catch {
        // try next
      }
    }
    return false;
  }

  /** Click through Flipkart checkout steps (address → offers → payment). */
  private async advanceCheckoutStep(label = 'continue'): Promise<boolean> {
    const clicked = await this.clickFirst([
      'text=Deliver Here',
      'text=DELIVER HERE',
      'text=Save and Deliver Here',
      'text=Save & Deliver Here',
      'text=Continue',
      'text=CONTINUE',
      'text=Save',
      'text=Confirm',
    ]);
    if (clicked) {
      await this.randomDelay(400, 700);
      console.log(`[checkout-bot] Checkout step: ${label}`);
    }
    return clicked;
  }

  /** Select a saved address card at checkout matching pin / name / mobile / locality. */
  private async selectSavedAddress(
    run: Pick<OrderRun, 'pinCode' | 'addressFullName' | 'addressMobile' | 'locality' | 'fullAddress'>,
  ): Promise<boolean> {
    const page = this.page!;
    const pin = run.pinCode.trim();
    const name = run.addressFullName.trim().toLowerCase();
    const mobile = run.addressMobile.replace(/\D/g, '').slice(-10);
    const locality = run.locality.trim().toLowerCase();
    const house = run.fullAddress.trim().toLowerCase();

    const clicked = await page
      .evaluate(
        ({ pinCode, nameHint, mobileHint, localityHint, houseHint }) => {
          const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
          const cards = [...document.querySelectorAll('label, div, li, button, [role="radio"], [role="button"]')].filter(
            (el) => {
              const t = norm(el.textContent ?? '');
              return t.includes(pinCode) && t.length > 20 && t.length < 450;
            },
          ) as HTMLElement[];

          let best: HTMLElement | null = null;
          let bestScore = 0;
          for (const el of cards) {
            const t = norm(el.textContent ?? '');
            let score = 15;
            if (nameHint && t.includes(nameHint)) score += 35;
            if (mobileHint && t.includes(mobileHint)) score += 25;
            if (localityHint && t.includes(localityHint)) score += 20;
            if (houseHint && houseHint.length > 2 && t.includes(houseHint)) score += 15;
            if (score > bestScore) {
              bestScore = score;
              best = el;
            }
          }
          if (!best || bestScore < 15) return false;
          best.scrollIntoView({ block: 'center', behavior: 'instant' });
          best.click();
          return true;
        },
        { pinCode: pin, nameHint: name, mobileHint: mobile, localityHint: locality, houseHint: house },
      )
      .catch(() => false);

    if (clicked) {
      await page.waitForTimeout(600);
      await this.clickFirst([
        'text=Deliver Here',
        'text=DELIVER HERE',
        'text=Save and Deliver Here',
        'text=Save & Deliver Here',
        'text=Continue',
        'text=CONTINUE',
      ]);
      console.log('[checkout-bot] Saved delivery address selected at checkout');
      return true;
    }

    try {
      const card = page
        .locator(
          `xpath=//*[contains(.,'${pin}') and (self::label or self::div or self::span)][not(ancestor::*[contains(@class,'breadcrumb')])]`,
        )
        .first();
      if (await card.isVisible({ timeout: 3000 })) {
        await card.click({ timeout: 4000 });
        await this.clickFirst(['text=Deliver Here', 'text=DELIVER HERE', 'text=Continue']);
        return true;
      }
    } catch {
      // no saved card
    }
    return false;
  }

  /** Keep clicking Continue until payment options appear. */
  private async ensureOnPaymentPage(maxSteps = 10): Promise<void> {
    const page = this.page!;
    for (let i = 0; i < maxSteps; i++) {
      const body = await page.locator('body').innerText().catch(() => '');
      const url = page.url();
      if (
        /payment|pay\b/i.test(url) ||
        /Cash on Delivery|Credit.*Debit|Debit.*Credit|Pay on delivery|Payment option/i.test(body)
      ) {
        console.log('[checkout-bot] Payment page ready');
        return;
      }
      const advanced = await this.clickFirst([
        'text=Continue',
        'text=CONTINUE',
        'text=Deliver Here',
        'text=DELIVER HERE',
        'text=Save and Deliver Here',
        'text=Proceed to Pay',
        'text=Proceed',
      ]);
      if (!advanced) break;
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await this.randomDelay(500, 800);
    }
  }

  /** True while Flipkart login/OTP screen is still showing — do NOT proceed to checkout. */
  private async isAwaitingOtp(): Promise<boolean> {
    const page = this.page!;
    const url = page.url();

    const otpDigitInputs = await page.locator("xpath=//input[@maxlength='1']").count();
    if (otpDigitInputs >= 4) return true;

    const onLoginUrl = url.includes('/login') || url.includes('account/login');
    if (!onLoginUrl) return false;

    const requestOtpVisible = await page
      .locator("xpath=//button[normalize-space()='Request OTP']")
      .first()
      .isVisible({ timeout: 400 })
      .catch(() => false);
    const verifyVisible = await page
      .locator("xpath=//button[normalize-space()='Verify']")
      .first()
      .isVisible({ timeout: 400 })
      .catch(() => false);
    const otpTelVisible = await page
      .locator("input[type='tel'], input[autocomplete='one-time-code']")
      .first()
      .isVisible({ timeout: 400 })
      .catch(() => false);

    return requestOtpVisible || verifyVisible || otpTelVisible;
  }

  /** Blocks until OTP is done and /account/orders loads (strict — no false positives). */
  private async waitUntilLoginConfirmed(accountId: string): Promise<void> {
    const page = this.page!;
    const timeoutMs = Number(process.env.OTP_TIMEOUT_MS ?? 300_000);
    const start = Date.now();

    console.log('[checkout-bot] OTP gate — waiting for you to enter OTP and verify login…');
    await page.bringToFront();

    while (Date.now() - start < timeoutMs) {
      if (await this.isAwaitingOtp()) {
        await page.waitForTimeout(1000);
        continue;
      }

      if (await this.verifyLoggedInViaAccountPage()) {
        await page
          .goto(POST_LOGIN_LANDING_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })
          .catch(() => {});
        // Do not press Escape here — it can cancel Flipkart address UI before automation runs.
        await this.saveSession(accountId);
        console.log(`[checkout-bot] Login confirmed — opened post-login page ${POST_LOGIN_LANDING_URL}`);
        return;
      }

      await page.waitForTimeout(1200);
    }

    throw new Error(
      'Login not confirmed — enter OTP in Chrome or Processing Orders, then verify, before checkout continues',
    );
  }

  /** Wait for OTP via API/APK or user completing login directly in the browser window. */
  private async waitForOtpOrBrowserLogin(sessionId: string): Promise<string | null> {
    const page = this.page!;
    const timeoutMs = Number(process.env.OTP_TIMEOUT_MS ?? 300_000);

    return new Promise((resolve, reject) => {
      let settled = false;

      const finish = (value: string | null) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      };

      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const onOtp = (otp: string) => {
        console.log('[checkout-bot] OTP received — filling automatically');
        finish(otp);
      };

      const timer = setTimeout(() => {
        fail(
          new Error(
            `OTP timeout — submit OTP on Processing Orders or type in Chrome within ${timeoutMs / 1000}s`,
          ),
        );
      }, timeoutMs);

      // Strict poll only — NO URL redirect shortcut (caused skipping OTP)
      const pollLogin = setInterval(async () => {
        try {
          if (await this.isAwaitingOtp()) return;
          if (await this.verifyLoggedInViaAccountPage()) {
            console.log('[checkout-bot] Manual OTP login verified via account page');
            finish(null);
          }
        } catch {
          // page may be navigating
        }
      }, 2000);

      const cleanup = () => {
        clearTimeout(timer);
        clearInterval(pollLogin);
        otpSessionManager.off(`otp:${sessionId}`, onOtp);
        otpSessionManager.stopAllPolls(sessionId);
      };

      otpSessionManager.once(`otp:${sessionId}`, onOtp);
      page.bringToFront().catch(() => {});
    });
  }

  private async fillOtpOnPage(otp: string): Promise<void> {
    const page = this.page!;
    await page.bringToFront();

    const otpInputs = page.locator("xpath=//input[@maxlength='1']");
    const count = await otpInputs.count();
    if (count >= 6) {
      for (let i = 0; i < 6; i++) {
        await otpInputs.nth(i).fill(otp[i]);
      }
    } else {
      await this.fastFill(
        [
          "input[type='tel']",
          "input[autocomplete='one-time-code']",
          "input[name*='otp' i]",
          "input[placeholder*='OTP' i]",
        ],
        otp,
      );
    }

    const verifySelectors = [
      "xpath=//button[normalize-space()='Verify']",
      'button:has-text("Verify")',
      'text=Verify',
      'text=Submit',
      "xpath=//button[normalize-space()='Login']",
    ];
    for (const sel of verifySelectors) {
      try {
        await page.locator(sel).first().click({ timeout: 3000 });
        break;
      } catch {
        // try next
      }
    }

    await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
    // Do not use URL redirect here — waitUntilLoginConfirmed verifies session strictly
  }

  private async humanType(selector: string, text: string): Promise<void> {
    await this.fastFill(selector, text);
  }

  private async detectCaptcha(): Promise<boolean> {
    const page = this.page!;
    for (const selector of CAPTCHA_SELECTORS) {
      try {
        const el = page.locator(selector).first();
        if (await el.isVisible({ timeout: 1500 })) return true;
      } catch {
        // not found
      }
    }
    return false;
  }

  private async handleCaptcha(runId: string, accountEmail: string): Promise<never> {
    await this.callbacks.onStatusChange(OrderRunStatus.CaptchaBlocked);
    await this.callbacks.onNotification(
      'CAPTCHA_BLOCKED',
      'Manual Intervention Required',
      `Captcha detected on account ${accountEmail} during run ${runId}`,
    );
    await prisma.orderRun.update({
      where: { id: runId },
      data: { status: OrderRunStatus.ManualIntervention },
    });
    throw new Error('CAPTCHA_BLOCKED');
  }

  private getChromePath(): string | undefined {
    const env = process.env.CHROME_EXECUTABLE_PATH;
    if (env) return env;
    const candidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium-browser',
    ];
    return candidates.find((p) => {
      try {
        const fs = require('node:fs');
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });
  }

  private buildContextOptions(
    proxyUrl?: string | null,
    storageState?: BrowserContextOptions['storageState'],
  ): BrowserContextOptions {
    const options: BrowserContextOptions = {
      // null viewport = use real maximized / fullscreen window size
      viewport: null,
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    };
    if (proxyUrl) options.proxy = { server: proxyUrl };
    if (storageState) options.storageState = storageState;
    options.geolocation = undefined;
    options.permissions = [];
    return options;
  }

  /** Force Chrome into fullscreen (always) after context/page create. */
  private async ensureFullscreenWindow(): Promise<void> {
    const page = this.page;
    if (!page) return;
    try {
      const session = await this.context!.newCDPSession(page);
      const { windowId } = (await session.send('Browser.getWindowForTarget')) as { windowId: number };
      await session.send('Browser.setWindowBounds', {
        windowId,
        bounds: { windowState: 'fullscreen' },
      });
      console.log('[checkout-bot] Chrome window set to fullscreen');
    } catch (err) {
      console.warn(
        '[checkout-bot] Fullscreen CDP failed — trying maximize:',
        err instanceof Error ? err.message : err,
      );
      try {
        const session = await this.context!.newCDPSession(page);
        const { windowId } = (await session.send('Browser.getWindowForTarget')) as { windowId: number };
        await session.send('Browser.setWindowBounds', {
          windowId,
          bounds: { windowState: 'maximized' },
        });
      } catch {
        /* non-fatal */
      }
    }
  }

  private async initContext(
    proxyUrl?: string | null,
    storageState?: BrowserContextOptions['storageState'],
  ): Promise<void> {
    if (this.context) {
      await this.context.close().catch(() => {});
    }
    this.context = await this.browser!.newContext(this.buildContextOptions(proxyUrl, storageState));
    await this.context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });
    this.page = await this.context.newPage();
    this.attachNavigationGuard();
    await this.ensureFullscreenWindow();
  }

  async launch(proxyUrl?: string | null): Promise<void> {
    const executablePath = this.getChromePath();
    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== 'false',
      executablePath,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--start-maximized',
        '--start-fullscreen',
      ],
    });
    await this.initContext(proxyUrl);
  }

  async close(): Promise<void> {
    await this.context?.close().catch(() => {});
    await this.browser?.close().catch(() => {});
    this.page = null;
    this.context = null;
    this.browser = null;
  }

  async restoreSession(account: Account): Promise<void> {
    if (!account.storageState || !this.browser) return;
    await this.initContext(
      account.proxyUrl,
      account.storageState as BrowserContextOptions['storageState'],
    );
  }

  /** Returns true when Flipkart shows an authenticated session (no OTP needed). */
  private async isLoggedIn(): Promise<boolean> {
    const page = this.page!;
    const context = this.context!;

    // Fast path: session cookies — only trust with visible account UI
    const cookies = await context.cookies(['https://www.flipkart.com', 'https://flipkart.com']);
    const hasSessionCookie = cookies.some(
      (c) =>
        (c.name === 'T' || c.name === 'SN' || c.name === 'S' || c.name === 'at') &&
        c.value.length > 8,
    );

    const loggedInSelectors = [
      'a[href*="/account/orders"]',
      'a[href*="viewcart"]',
      'a[href*="/account/"]',
      'text=Logout',
      'text=My Account',
      'text=My Orders',
      '[data-testid="account"]',
      "xpath=//div[contains(@class,'HawkEyeHeader')]//span[normalize-space()='Account']",
      "xpath=//span[normalize-space()='Account' and ancestor::div[contains(@class,'header') or contains(@class,'Header')]]",
      "xpath=//a[contains(@href,'account') and contains(.,'Account')]",
      "xpath=//*[contains(@class,'header') or contains(@class,'Header')]//*[normalize-space()='Account']",
    ];

    for (const selector of loggedInSelectors) {
      try {
        if (await page.locator(selector).first().isVisible({ timeout: 800 })) return true;
      } catch {
        // try next
      }
    }

    // Playwright role-based (Flipkart 2024+ header)
    try {
      const accountInHeader = page
        .locator('header, [class*="Header"], [class*="header"]')
        .getByText('Account', { exact: true })
        .first();
      if (await accountInHeader.isVisible({ timeout: 800 })) return true;
    } catch {
      // not found
    }

    // Cart badge usually only appears when logged in
    try {
      const cart = page.locator('a[href*="viewcart"], [class*="cart" i]').first();
      if (await cart.isVisible({ timeout: 600 })) {
        const cartText = await cart.innerText().catch(() => '');
        if (/\d/.test(cartText)) return true;
      }
    } catch {
      // optional
    }

    // On login page with OTP form = not logged in
    const onOtpLoginPage =
      (await page
        .locator("xpath=//button[normalize-space()='Request OTP']")
        .first()
        .isVisible({ timeout: 400 })
        .catch(() => false)) ||
      (await page
        .locator("xpath=//input[@maxlength='1']")
        .first()
        .isVisible({ timeout: 400 })
        .catch(() => false));

    if (onOtpLoginPage) return false;

    // Require session cookie + header signal (avoid guest false positives)
    if (hasSessionCookie) {
      const guestLogin = page.locator('a:has-text("Login"), a[href*="login"]').first();
      const showsGuestLogin = await guestLogin.isVisible({ timeout: 400 }).catch(() => false);
      if (!showsGuestLogin) return true;
    }

    return false;
  }

  /** Navigate to orders page — definitive login check (slower, use after OTP). */
  private async verifyLoggedInViaAccountPage(): Promise<boolean> {
    const page = this.page!;
    const returnUrl = page.url();
    try {
      await page.goto('https://www.flipkart.com/account/orders?link=home_orders', {
        waitUntil: 'domcontentloaded',
        timeout: 20000,
      });
      const url = page.url();
      const loggedIn = url.includes('flipkart.com') && !url.includes('/login') && !url.includes('account/login');
      if (!loggedIn && returnUrl.includes('flipkart.com')) {
        await page.goto(returnUrl, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      }
      return loggedIn;
    } catch {
      return false;
    }
  }

  /** Navigate home and verify authenticated session before continuing checkout. */
  private async confirmLoginSuccess(accountId: string): Promise<void> {
    const page = this.page!;

    if (await this.isLoggedIn()) {
      await page.goto('https://www.flipkart.com', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await this.dismissPopups();
      await this.saveSession(accountId);
      console.log('[checkout-bot] Login confirmed');
      return;
    }

    if (await this.verifyLoggedInViaAccountPage()) {
      await page.goto('https://www.flipkart.com', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await this.dismissPopups();
      await this.saveSession(accountId);
      console.log('[checkout-bot] Login confirmed via account page');
      return;
    }

    for (let attempt = 0; attempt < 20; attempt++) {
      if (await this.isLoggedIn()) {
        await page.goto('https://www.flipkart.com', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
        await this.dismissPopups();
        await this.saveSession(accountId);
        console.log('[checkout-bot] Login confirmed after wait');
        return;
      }
      if (attempt === 5) {
        await page.goto('https://www.flipkart.com', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      }
      await page.waitForTimeout(1000);
    }
    throw new Error('Login failed — OTP invalid or session not established');
  }

  async saveSession(accountId: string): Promise<void> {
    if (!this.context) return;
    const state = await this.context.storageState();
    await prisma.account.update({
      where: { id: accountId },
      data: { storageState: state as object, lastLoginAt: new Date(), status: 'Active' },
    });
  }

  // ─── Authentication ───────────────────────────────────────────────────────

  async login(ctx: OrderRunContext): Promise<void> {
    const { account, run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.LoggingIn, { step: 'login_start' });

    // Fresh login every run — clear cookies so OTP step is always required
    await this.context!.clearCookies();
    await page.goto('https://www.flipkart.com/account/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await this.dismissPopups();

    if (await this.detectCaptcha()) {
      await this.handleCaptcha(run.id, account.email);
    }

    const emailSelectors = [
      "xpath=//input[following-sibling::label[contains(., 'Email') or contains(., 'Mobile')]]",
      "input[type='text'][class*='r4vIwl']",
      'input[type="email"]',
      'input[name="email"]',
      'input[autocomplete="email"]',
    ];

    await this.fastFill(emailSelectors, account.email);
    await this.randomDelay(50, 100);
    await page
      .click("xpath=//button[normalize-space()='Request OTP']")
      .catch(() => page.click('text=Request OTP'));

    const sessionId = await otpSessionManager.createSession(account.email, run.id);
    otpSessionManager.startAutoOtpPolls(sessionId, account);
    const hasAutoOtp =
      Boolean(account.otpKey) ||
      isOtpPlatformConfigured() ||
      (isInstamailWebmailConfigured() && Boolean(decryptAccountPassword(account)));
    await this.callbacks.onNotification(
      'OTP_WAITING',
      'OTP required',
      hasAutoOtp
        ? `Auto OTP (Instamail/SMS) for ${account.email} — or type in Chrome / Processing Orders`
        : `Enter OTP on Processing Orders OR type in Chrome for ${account.email}`,
    );
    await this.callbacks.onStatusChange(OrderRunStatus.LoggingIn, {
      step: 'awaiting_otp',
      otpSessionId: sessionId,
    });

    console.log('[checkout-bot] Waiting for OTP — auto-poll + Chrome / Processing Orders fallback…');
    const otp = await this.waitForOtpOrBrowserLogin(sessionId);

    if (otp) {
      await this.fillOtpOnPage(otp);
    }

    // Hard gate: product page ONLY after OTP + verified session
    await this.waitUntilLoginConfirmed(account.id);
    await this.callbacks.onStatusChange(OrderRunStatus.LoggingIn, { step: 'login_done' });
  }

  /** Expand user input into all label forms Flipkart might show. */
  private buildVariantSearchTerms(variant: string): string[] {
    const terms = new Set<string>();
    const v = variant.trim();
    if (!v) return [];

    terms.add(v);

    // Storage-only number: "256" → "256 GB"
    if (/^\d+$/.test(v)) {
      terms.add(`${v} GB`);
      terms.add(`${v}GB`);
      terms.add(`${v} TB`);
      terms.add(`${v}TB`);
    }

    const storageOnly = v.match(/^(\d+)\s*(GB|TB)$/i);
    if (storageOnly) {
      const [, num, unit] = storageOnly;
      terms.add(`${num} ${unit.toUpperCase()}`);
      terms.add(`${num}${unit.toUpperCase()}`);
      terms.add(num);
    }

    const shorthand = v.match(/^(\d+)\s*[\/+\-]\s*(\d+)$/);
    if (shorthand) {
      const [, ram, storage] = shorthand;
      terms.add(`${storage} GB + ${ram} GB`);
      terms.add(`${storage}GB + ${ram}GB`);
      terms.add(`${storage} GB+ ${ram} GB`);
      terms.add(`${storage} GB (${ram} GB RAM)`);
      terms.add(`${storage}GB (${ram}GB RAM)`);
      terms.add(`${storage} GB`);
      terms.add(`${storage}/${ram}`);
      terms.add(`${ram}/${storage}`);
    }

    const longForm = v.match(/(\d+)\s*GB\s*\+\s*(\d+)\s*GB/i);
    if (longForm) {
      const [, storage, ram] = longForm;
      terms.add(`${ram}/${storage}`);
      terms.add(`${storage} GB + ${ram} GB`);
      terms.add(`${storage} GB`);
    }

    return [...terms];
  }

  /** Score how well a Flipkart variant tile text matches requested terms (higher = better). */
  private scoreVariantMatch(tileText: string, terms: string[]): number {
    const n = tileText.replace(/\s+/g, ' ').trim().toLowerCase();
    if (/out\s*of\s*stock|currently unavailable/i.test(n)) return -1;
    let best = 0;
    for (const term of terms) {
      const t = term.toLowerCase().replace(/\s+/g, ' ');
      if (n === t) best = Math.max(best, 100);
      else if (n.startsWith(t) || n.includes(`${t}\n`) || n.includes(`${t} `)) best = Math.max(best, 90);
      else if (n.includes(t)) best = Math.max(best, 80);
      else if (/^\d+$/.test(t) && new RegExp(`\\b${t}\\s*(gb|tb)\\b`, 'i').test(n)) best = Math.max(best, 75);
      else if (/^(\d+)\/(\d+)$/.test(t)) {
        const [, a, b] = t.match(/^(\d+)\/(\d+)$/)!;
        if (n.includes(a) && n.includes(b)) best = Math.max(best, 70);
      }
    }
    return best;
  }

  /** Score color candidate text against user-supplied terms. */
  private scoreColorMatch(text: string, terms: string[]): number {
    const n = text.replace(/\s+/g, ' ').trim().toLowerCase();
    let best = 0;
    for (const term of terms) {
      const t = term.toLowerCase();
      if (n === t) best = Math.max(best, 100);
      else if (n.startsWith(t)) best = Math.max(best, 90);
      else if (n.includes(t)) best = Math.max(best, 75);
      else if (t.split(/\s+/).every((w) => n.includes(w))) best = Math.max(best, 65);
    }
    return best;
  }

  private async waitForProductPageReady(): Promise<void> {
    const page = this.page!;
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await Promise.race([
      page
        .waitForFunction(
          () => {
            const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
            const agg = (root: Element) => {
              const parts = [...root.querySelectorAll('div[dir="auto"]')]
                .map((d) => norm(d.textContent ?? ''))
                .filter(Boolean);
              if (parts.length >= 2) return norm(parts.join(''));
              return norm((root as HTMLElement).innerText ?? root.textContent ?? '');
            };
            for (const el of document.querySelectorAll('div, button, [role="button"], a')) {
              const t = agg(el);
              if (!/buy now at|buy at ₹|buy now|^add to cart$/i.test(t)) continue;
              const r = el.getBoundingClientRect();
              if (r.width > 40 && r.height > 18) return true;
            }
            return false;
          },
          { timeout: 15000 },
        )
        .catch(() => {}),
      page
        .locator('[class*="selling-price"], [class*="price"]')
        .first()
        .waitFor({ state: 'visible', timeout: 15000 }),
    ]).catch(() => {});
    await page.waitForTimeout(200);
  }

  /** Fail fast when Flipkart shows upcoming sale / no buy button. */
  private async assertProductBuyable(): Promise<void> {
    const page = this.page!;
    const body = (await page.locator('body').innerText().catch(() => '')).toLowerCase();

    if (/sale starts in/.test(body)) {
      const match = body.match(/sale starts in[^\n]*/i);
      throw new Error(
        `Sale not started yet (${match?.[0]?.trim() ?? 'countdown active'}). Use a live product or wait for sale.`,
      );
    }

    const hasBuyBtn = await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const agg = (root: Element) => {
          const parts = [...root.querySelectorAll('div[dir="auto"]')]
            .map((d) => norm(d.textContent ?? ''))
            .filter(Boolean);
          if (parts.length >= 2) return norm(parts.join(''));
          return norm((root as HTMLElement).innerText ?? root.textContent ?? '');
        };
        for (const el of document.querySelectorAll('div, button, [role="button"], a')) {
          const t = agg(el);
          if (!/buy now at|buy at ₹|buy at|buy now|^add to cart$/i.test(t)) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 40 && r.height > 18) return true;
        }
        return false;
      })
      .catch(() => false);

    if (!hasBuyBtn) {
      if (/notify me|coming soon|not available/i.test(body)) {
        throw new Error('Product not buyable — Notify Me / coming soon (no Buy button on page).');
      }
      throw new Error('No Buy Now / Buy at / Add to cart button found on product page.');
    }
  }

  /**
   * Set delivery on PDP: Select delivery location → pick saved address or Add New → fill form.
   */
  private async ensureDeliveryLocationOnProductPage(run: OrderRun): Promise<void> {
    const page = this.page!;
    const { pinCode } = run;
    const body = await page.locator('body').innerText().catch(() => '');

    const locationOk =
      !/location not set/i.test(body) &&
      (body.includes(pinCode) || /delivery by|free delivery|delivery details/i.test(body));

    if (locationOk) {
      console.log('[checkout-bot] Delivery location already set on product page');
      return;
    }

    console.log('[checkout-bot] Setting delivery location on product page…');
    await this.openSelectDeliveryLocationOnPdp();
    await this.dismissFlipkartLocationPrompts();

    const modalOpen = await page
      .locator("xpath=//*[contains(.,'Select delivery address')]")
      .first()
      .isVisible({ timeout: 4000 })
      .catch(() => false);

    if (modalOpen) {
      await this.handleDeliveryAddressModal(run);
    } else {
      await this.tryPincodeSearchOnPdp(run);
    }

    const bodyAfter = await page.locator('body').innerText().catch(() => '');
    if (/location not set/i.test(bodyAfter)) {
      console.warn('[checkout-bot] Location may still show unset — continuing anyway');
    } else {
      console.log('[checkout-bot] Delivery location set on product page');
    }
  }

  private async tryPincodeSearchOnPdp(run: OrderRun): Promise<void> {
    const page = this.page!;
    const pinInput = page
      .locator(
        "input[placeholder*='PIN' i], input[placeholder*='Pincode' i], input[name*='pin' i], input[type='search']",
      )
      .first();

    if (await pinInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await pinInput.fill(run.pinCode);
      await page.waitForTimeout(900);
      await page.keyboard.press('Enter').catch(() => {});
      await page.waitForTimeout(1000);
    }

    const picked = await this.selectAddressInDeliveryModal(run.pinCode, run.locality, run.fullAddress);
    if (!picked) {
      await this.addNewAddressFromDeliveryModal(run);
    }
  }

  /** Handle "Select delivery address" modal — saved list, search, or Add New. */
  private async handleDeliveryAddressModal(run: OrderRun): Promise<void> {
    const page = this.page!;
    console.log('[checkout-bot] Delivery address modal open');

    const searchInput = page
      .locator(
        "input[placeholder*='Search by area' i], input[placeholder*='pin code' i], input[type='search']",
      )
      .first();
    if (await searchInput.isVisible({ timeout: 2000 }).catch(() => false)) {
      await searchInput.fill(run.pinCode);
      await page.waitForTimeout(1200);
    }

    const picked = await this.selectAddressInDeliveryModal(run.pinCode, run.locality, run.fullAddress);
    if (picked) return;

    await this.addNewAddressFromDeliveryModal(run);
  }

  /** Click + Add New in modal and fill the Flipkart address form. */
  private async addNewAddressFromDeliveryModal(run: OrderRun): Promise<void> {
    const page = this.page!;
    const productUrl = run.productUrl;

    console.log('[checkout-bot] No matching saved address — Add New…');
    await this.clickFirst(['text=+ Add New', 'text=Add New', 'text=ADD NEW']);
    await page.waitForTimeout(1000);
    await this.dismissFlipkartLocationPrompts();

    const onForm =
      /addaddress|add\/form|changeShippingAddress/i.test(page.url()) ||
      (await page.locator("text=Add delivery address").first().isVisible({ timeout: 3000 }).catch(() => false));

    if (onForm) {
      await this.fillFlipkartAddressForm(run);
      await this.saveFlipkartAddress();
      if (!page.url().includes('/p/') && !/flipkart\.com\/[^/]+\/p\//.test(page.url())) {
        await page.goto(productUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
        await page.waitForTimeout(800);
      }
      return;
    }

    await this.fillFlipkartAddressForm(run).catch(() => {});
    await this.saveFlipkartAddress().catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }

  /** Click a saved/suggested address row inside the delivery modal. Returns true if selected. */
  private async selectAddressInDeliveryModal(
    pinCode: string,
    locality: string,
    fullAddress: string,
  ): Promise<boolean> {
    const page = this.page!;
    const modalOpen = await page
      .locator("xpath=//*[contains(.,'Select delivery address')]")
      .first()
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    if (!modalOpen) return false;

    console.log('[checkout-bot] Select delivery address modal — picking best match…');

    const locHint = locality.trim().slice(0, 12);
    const addrHint = fullAddress.trim().slice(0, 20);

    const picked = await page.evaluate(
      ({ pin, locHint, addrHint }) => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const heading = [...document.querySelectorAll('*')].find((el) =>
          /^select delivery address$/i.test(norm(el.textContent ?? '')),
        );
        let root: Element | null = heading?.closest('div') ?? null;
        for (let i = 0; i < 5 && root?.parentElement; i++) {
          const inner = root.querySelectorAll('div, li, button, [role="button"]');
          const hasPin = [...inner].some((el) => (el.textContent ?? '').includes(pin));
          if (hasPin) break;
          root = root.parentElement;
        }
        if (!root) return false;

        const rows = [...root.querySelectorAll('div, li, button, [role="button"], span')].filter(
          (el) => {
            const t = norm(el.textContent ?? '');
            return (
              t.includes(pin) &&
              t.length > 25 &&
              t.length < 280 &&
              !/^select delivery address$/i.test(t) &&
              !/^search/i.test(t)
            );
          },
        ) as HTMLElement[];

        if (!rows.length) return false;

        const score = (el: HTMLElement) => {
          const t = norm(el.innerText ?? '');
          let s = 0;
          if (addrHint && t.toLowerCase().includes(addrHint.toLowerCase())) s += 100;
          if (locHint && t.toLowerCase().includes(locHint.toLowerCase())) s += 80;
          if (t.includes(pin)) s += 20;
          s -= t.length / 100;
          return s;
        };

        rows.sort((a, b) => score(b) - score(a));
        const best = rows[0];
        best.scrollIntoView({ behavior: 'instant', block: 'center' });
        best.click();
        return true;
      },
      { pin: pinCode, locHint, addrHint },
    );

    if (!picked) {
      const fallback = page
        .locator(
          `xpath=//*[contains(.,'Select delivery address')]/ancestor::div[1]//*[contains(.,'${pinCode}') and string-length(normalize-space()) > 25]`,
        )
        .first();
      if (await fallback.isVisible({ timeout: 3000 }).catch(() => false)) {
        await fallback.click({ timeout: 5000 });
        console.log('[checkout-bot] Address selected via fallback locator');
        await page.waitForTimeout(1200);
        return true;
      }
    } else {
      await page.waitForTimeout(1200);
      return true;
    }

    await page.waitForTimeout(800);

    const stillOpen = await page
      .locator("xpath=//*[normalize-space(text())='Select delivery address']")
      .first()
      .isVisible({ timeout: 1500 })
      .catch(() => false);

    if (stillOpen) {
      const clicked = await page
        .locator(
          "xpath=//*[contains(.,'Select delivery address')]/following::*[contains(.,'" +
            pinCode +
            "')][1]",
        )
        .first()
        .click({ timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      await page.waitForTimeout(800);
      return clicked;
    }

    return !!picked;
  }

  /** True when URL is the product detail page (not help centre, image viewer, etc.). */
  private isProductPage(url: string): boolean {
    return (
      /\/p\//.test(url) &&
      !url.includes('full-image-view') &&
      !url.includes('full_image') &&
      !url.includes('helpcentre') &&
      !url.includes('/help/')
    );
  }

  /** Flipkart pages that trap the bot if left unattended. */
  private isBlockedFlipkartPage(url: string): boolean {
    return /helpcentre|\/help\/|full-image|account\/orders|seller\.flipkart/i.test(url);
  }

  /** Return to product page if bot navigated away (help centre, image viewer, etc.). */
  private async recoverToProductPage(productUrl: string, reason?: string): Promise<void> {
    const page = this.page!;
    const url = page.url();
    if (this.isProductPage(url)) return;

    const tag = reason ? ` (${reason})` : '';
    console.warn(`[checkout-bot] Recovering to product page${tag} — was: ${url.slice(0, 100)}`);
    await page.goto(productUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(300);
    await this.waitForProductPageReady();
  }

  /** @deprecated use recoverToProductPage */
  private async guardProductPage(productUrl: string): Promise<void> {
    await this.recoverToProductPage(productUrl);
  }

  /**
   * Select variant tile (e.g. "256 GB", "512 GB", "128 GB + 8 GB", "12/256").
   * Strategy: use JS to find the variant section, collect all tiles, pick best match.
   * Never relies on XPaths that span the full page — scoped to variant container.
   */
  private async selectProductVariant(variant: string): Promise<void> {
    const page = this.page!;
    const terms = this.buildVariantSearchTerms(variant);
    console.log(`[checkout-bot] Variant "${variant}" — terms: ${terms.join(' | ')}`);

    // Use JS evaluation to find and click the correct tile safely
    const clicked = await page.evaluate((termList: string[]) => {
      // Find the variant section heading
      const headings = [...document.querySelectorAll('*')].filter((el) => {
        const t = (el.textContent ?? '').trim();
        return /^Variant(\s*:|$)/i.test(t) || /^(Storage|RAM|Memory)(\s*:|$)/i.test(t);
      });
      if (!headings.length) return false;

      let section: Element | null = headings[0].closest('div, section') ?? headings[0].parentElement;
      // Walk up to a container that holds variant tiles
      for (let i = 0; i < 4 && section?.parentElement; i++) {
        const inner = section.querySelectorAll('li, div, button, [role="button"]');
        const hasTile = [...inner].some((el) => /\d+\s*(GB|TB)/i.test(el.textContent ?? ''));
        if (hasTile) break;
        section = section.parentElement;
      }
      if (!section) return false;

      // Collect tiles: GB/TB text (₹ optional — iPhone layout has price in same box)
      const tiles = [...section.querySelectorAll('li, div, button, a, [role="button"]')].filter((el) => {
        const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (t.length < 2 || t.length > 120) return false;
        if (!/\d+\s*(GB|TB)/i.test(t)) return false;
        // Prefer leaf-ish tiles (not huge containers)
        const childTiles = [...el.querySelectorAll('li, div, button')].filter((c) =>
          /\d+\s*(GB|TB)/i.test(c.textContent ?? ''),
        );
        return childTiles.length <= 1;
      });

      if (!tiles.length) return false;

      // Score and click best match
      let bestEl: Element | null = null;
      let bestScore = 0;

      for (const tile of tiles) {
        const t = (tile.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (/out\s*of\s*stock|unavailable/i.test(t)) continue;
        for (const term of termList) {
          const tv = term.toLowerCase().replace(/\s+/g, ' ');
          let score = 0;
          if (t === tv) score = 100;
          else if (t.startsWith(tv)) score = 90;
          else if (t.includes(tv)) score = 80;
          else if (/^\d+$/.test(tv) && new RegExp(`\\b${tv}\\s*(gb|tb)\\b`, 'i').test(t)) score = 75;
          else if (/^(\d+)\/(\d+)$/.test(tv)) {
            const [, a, b] = tv.match(/^(\d+)\/(\d+)$/) ?? [];
            if (a && b && t.includes(a) && t.includes(b)) score = 70;
          }
          if (score > bestScore) { bestScore = score; bestEl = tile; }
        }
      }

      if (bestEl && bestScore >= 65) {
        (bestEl as HTMLElement).click();
        return true;
      }
      return false;
    }, terms);

    if (clicked) {
      await page.waitForTimeout(800);
      console.log(`[checkout-bot] Variant selected via JS evaluation`);
      return;
    }

    // Fallback: Playwright locators, scoped under variant heading
    const variantSection = page.locator(
      "xpath=//*[normalize-space(text())='Variant' or starts-with(normalize-space(text()),'Variant') or normalize-space(text())='Storage']/following-sibling::*[1] | //*[normalize-space(text())='Variant' or starts-with(normalize-space(text()),'Variant') or normalize-space(text())='Storage']/parent::*/following-sibling::div[1]",
    ).first();

    for (const term of terms) {
      try {
        const tile = variantSection.locator(`text=${term}`).first();
        if (await tile.isVisible({ timeout: 2000 })) {
          await tile.click({ timeout: 5000 });
          await page.waitForTimeout(800);
          console.log(`[checkout-bot] Variant "${term}" selected via section locator`);
          return;
        }
      } catch { /* next */ }
    }

    console.warn(`[checkout-bot] Variant "${variant}" not matched — proceeding with URL default`);
  }

  /**
   * Select color swatch.
   * CRITICAL: Never click <img> elements directly — that opens full-image-view.
   * Instead click the clickable CONTAINER (li/div/button) that wraps the swatch img.
   */
  private async selectProductColor(color: string): Promise<void> {
    const page = this.page!;
    const c = color.trim();
    if (!c) return;

    const terms = [...new Set([c, ...c.split(/\s+/).filter((w) => w.length > 2)])];
    console.log(`[checkout-bot] Color "${c}" — terms: ${terms.join(' | ')}`);

    const alreadySelected = await page.evaluate((termList: string[]) => {
      const body = document.body.innerText.replace(/\s+/g, ' ').toLowerCase();
      const m = body.match(/selected color:\s*([^(\n]+)/i);
      if (!m) return false;
      const selected = m[1].trim().toLowerCase();
      return termList.some((t) => selected.includes(t.toLowerCase()) || t.toLowerCase().includes(selected));
    }, terms);

    if (alreadySelected) {
      console.log(`[checkout-bot] Color "${c}" already selected on page — skipping`);
      return;
    }

    // Use JS to find and click swatch container — NEVER clicks img directly
    const clicked = await page.evaluate((termList: string[]) => {
      // Find color section
      const colorHeading = [...document.querySelectorAll('*')].find((el) => {
        const t = (el.textContent ?? '').trim();
        return /^Selected Color(\s*:|$)/i.test(t) || /^Colour(\s*:|$)/i.test(t) || /^Color(\s*:|$)/i.test(t);
      });
      const scope: Element = (colorHeading?.closest('div, section')?.parentElement ?? colorHeading?.parentElement ?? document.body);

      // Collect swatch containers: li/div/button/[role=button] that contain an img
      const swatches = [...scope.querySelectorAll('li, div[role="button"], button, a')].filter((el) => {
        return el.querySelector('img') && (el.textContent ?? '').trim().length < 100;
      });

      if (!swatches.length) return false;

      let bestEl: Element | null = null;
      let bestScore = 0;

      for (const swatch of swatches) {
        const img = swatch.querySelector('img');
        const alt = (img?.getAttribute('alt') ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
        const title = (img?.getAttribute('title') ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
        const combined = `${alt} ${title} ${(swatch.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase()}`;

        for (const term of termList) {
          const t = term.toLowerCase();
          let score = 0;
          if (alt === t || title === t) score = 100;
          else if (alt.startsWith(t) || title.startsWith(t)) score = 90;
          else if (combined.includes(t)) score = 75;
          else if (t.split(' ').every((w) => combined.includes(w))) score = 65;
          if (score > bestScore) { bestScore = score; bestEl = swatch; }
        }
      }

      if (bestEl && bestScore >= 60) {
        (bestEl as HTMLElement).click();
        return true;
      }
      return false;
    }, terms);

    if (clicked) {
      await page.waitForTimeout(800);
      console.log(`[checkout-bot] Color selected via JS evaluation`);
      return;
    }

    // Fallback: click the li/button PARENT of a matching img — never the img itself
    for (const term of terms) {
      try {
        const matchingImg = page.locator(`img[alt*="${term}" i], img[title*="${term}" i]`).first();
        if (await matchingImg.isVisible({ timeout: 2000 })) {
          // Click parent container, not the img
          await matchingImg.evaluate((img: HTMLElement) => {
            const clickable = img.closest('li, button, [role="button"], a') ?? img.parentElement;
            (clickable as HTMLElement | null)?.click();
          });
          await page.waitForTimeout(800);
          console.log(`[checkout-bot] Color "${term}" selected via img parent`);
          return;
        }
      } catch { /* next */ }
    }

    console.warn(`[checkout-bot] Color "${color}" not matched — proceeding with URL default`);
  }

  private async dismissBrowserPermissionPrompts(): Promise<void> {
    const page = this.page!;
    for (const label of [
      'Never allow',
      'Block',
      'Not now',
      'Close',
      'No thanks',
      'Don\'t allow',
      'Cancel',
    ]) {
      await page.locator(`text=${label}`).first().click({ timeout: 600 }).catch(() => {});
    }
    await page.keyboard.press('Escape').catch(() => {});
  }

  /** Dismiss Flipkart in-page location prompts — never use live GPS. */
  private async dismissFlipkartLocationPrompts(): Promise<void> {
    const page = this.page!;
    await this.dismissBrowserPermissionPrompts();
    const modalClose = page.locator(
      "xpath=//*[contains(.,'Select delivery address') or contains(.,'Add delivery address')]//button[@aria-label='Close' or normalize-space()='×' or normalize-space()='✕']",
    ).first();
    // Do NOT click "Use my current location" / "Use my location"
    await page.evaluate(() => {
      for (const el of [...document.querySelectorAll('*')]) {
        const t = (el.textContent ?? '').trim();
        if (/^use my (current )?location$/i.test(t)) {
          (el as HTMLElement).blur?.();
        }
      }
    }).catch(() => {});
    await modalClose.click({ timeout: 800 }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }

  /** Flipkart "Update with these details?" → CONFIRM. */
  private async confirmFlipkartAddressSuggestion(): Promise<void> {
    const page = this.page!;
    const open = await page
      .locator("xpath=//*[contains(.,'Update with these details')]")
      .first()
      .isVisible({ timeout: 2000 })
      .catch(() => false);
    if (!open) return;

    console.log('[checkout-bot] Confirming suggested address details…');
    await this.clickFirst(['text=CONFIRM', 'text=Confirm', 'text=Yes', 'text=OK']);
    await page.waitForTimeout(800);
  }

  /** Close Flipkart state/city picker overlays opened by accidental clicks. */
  private async dismissAddressPickerModals(): Promise<void> {
    const page = this.page!;
    for (const title of ['Select State', 'Select City']) {
      const open = await page
        .locator(`xpath=//*[normalize-space(text())='${title}']`)
        .first()
        .isVisible({ timeout: 400 })
        .catch(() => false);
      if (!open) continue;
      console.log(`[checkout-bot] Dismissing "${title}" picker`);
      await page.keyboard.press('Escape').catch(() => {});
      await page
        .locator(
          `xpath=//*[normalize-space(text())='${title}']/ancestor::div[1]//*[name()='svg' or @aria-label='Back' or contains(@class,'back')][1]`,
        )
        .first()
        .click({ timeout: 1200 })
        .catch(() => {});
      await page.waitForTimeout(300);
    }
  }

  /** Fill a Flipkart form field by label / placeholder text (floating-label inputs). */
  private async fillByLabel(patterns: RegExp[], value: string): Promise<boolean> {
    if (!value.trim()) return false;
    const page = this.page!;

    for (const pattern of patterns) {
      try {
        const byLabel = page.getByLabel(pattern).first();
        if (await byLabel.isVisible({ timeout: 1500 })) {
          const current = await byLabel.inputValue().catch(() => '');
          if (current.replace(/\s/g, '') === value.replace(/\s/g, '')) return true;
          await byLabel.fill(value);
          return true;
        }
      } catch {
        /* try next */
      }
    }

    const filled = await page.evaluate(
      ({ patternSources, text }) => {
        const patterns = patternSources.map((s) => new RegExp(s, 'i'));
        const matches = (label: string) => patterns.some((re) => re.test(label));

        for (const input of [...document.querySelectorAll('input, textarea')]) {
          if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) continue;
          if (input.type === 'hidden' || input.disabled || input.readOnly) continue;

          const id = input.id;
          const labelEl = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
          const wrap = input.closest('label, div, section');
          const labelText = [
            labelEl?.textContent ?? '',
            input.getAttribute('aria-label') ?? '',
            input.getAttribute('placeholder') ?? '',
            wrap?.textContent?.slice(0, 80) ?? '',
          ]
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();

          if (!matches(labelText)) continue;

          input.focus();
          input.value = text;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
        return false;
      },
      { patternSources: patterns.map((p) => p.source), text: value },
    );

    return filled;
  }

  /** Read current value of an address field without opening pickers. */
  private async readFieldValue(patterns: RegExp[]): Promise<string> {
    const page = this.page!;
    for (const pattern of patterns) {
      try {
        const loc = page.getByLabel(pattern).first();
        if (await loc.isVisible({ timeout: 800 })) {
          return (await loc.inputValue()).trim();
        }
      } catch {
        /* next */
      }
    }
    return '';
  }

  /** Select "Home" address type only inside add-address form/modal (never top navbar). */
  private async selectHomeAddressType(): Promise<void> {
    const page = this.page!;
    console.log('[checkout-bot] Address type: selecting "Home"...');
    const candidates: Locator[] = [
      page.locator('form label').filter({ hasText: /^\s*Home\s*$/i }).first(),
      page.locator("[role='dialog'] label").filter({ hasText: /^\s*Home\s*$/i }).first(),
      page.locator('form button').filter({ hasText: /^\s*Home\s*$/i }).first(),
      page.locator("form [role='button']").filter({ hasText: /^\s*Home\s*$/i }).first(),
      page.locator("[role='dialog'] button").filter({ hasText: /^\s*Home\s*$/i }).first(),
      page.locator("[role='dialog'] [role='button']").filter({ hasText: /^\s*Home\s*$/i }).first(),
    ];

    for (const loc of candidates) {
      try {
        if (!(await loc.isVisible({ timeout: 500 }).catch(() => false))) continue;
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        await loc.click({ timeout: 1800 }).catch(() => {});
        await page.waitForTimeout(150);
        console.log('[checkout-bot] Address type: "Home" selected via form/dialog locator');
        return;
      } catch {
        // try next candidate
      }
    }

    const clickedByJs = await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
        const isVisible = (el: Element): el is HTMLElement => {
          if (!(el instanceof HTMLElement)) return false;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none')
            return false;
          const rect = el.getBoundingClientRect();
          return rect.width > 12 && rect.height > 10;
        };

        const saveBtn = [...document.querySelectorAll('button,[role="button"]')]
          .filter(isVisible)
          .find((el) => /save address|save and deliver|deliver here/i.test(norm(el.textContent ?? '')));

        let scope: Element = document.body;
        if (saveBtn) {
          const scoped =
            saveBtn.closest('form, [role="dialog"], section, main, div') ??
            saveBtn.parentElement ??
            document.body;
          scope = scoped;
        }

        const options = [...scope.querySelectorAll('label, button, [role="button"], span, div')].filter((el) => {
          if (!isVisible(el)) return false;
          if (el.closest('header, nav, footer, [class*="header" i], [class*="menu" i]')) return false;
          const text = norm(el.textContent ?? '');
          return text === 'home';
        });
        const target = options[0] as HTMLElement | undefined;
        if (!target) return false;

        const nestedInput = target.querySelector('input[type="radio"], input[type="checkbox"]');
        if (nestedInput instanceof HTMLElement) nestedInput.click();
        target.click();
        return true;
      })
      .catch(() => false);

    if (clickedByJs) {
      await page.waitForTimeout(150);
      console.log('[checkout-bot] Address type: "Home" selected via JS fallback');
      return;
    }
    console.warn('[checkout-bot] Address type: could not confirm "Home" click');
  }

  /** True when Flipkart add-address form is visible. */
  private async isOnAddressForm(): Promise<boolean> {
    const page = this.page!;
    const url = page.url();
    if (/addaddress|changeShippingAddress|add\/form/i.test(url)) return true;
    const body = (await page.locator('body').innerText().catch(() => '')).slice(0, 4000);
    return /add delivery address|full name \(required\)|save address|house no\./i.test(body);
  }

  /** Fill one Flipkart address field — label, role, placeholder, then JS. */
  private async fillFlipkartField(labelPatterns: RegExp[], value: string): Promise<boolean> {
    if (!value.trim()) return false;
    const page = this.page!;
    const text = value.trim();

    for (const pattern of labelPatterns) {
      try {
        const byRole = page.getByRole('textbox', { name: pattern }).first();
        if (await byRole.isVisible({ timeout: 1500 })) {
          await byRole.scrollIntoViewIfNeeded().catch(() => {});
          await byRole.click({ timeout: 2000 });
          await byRole.fill(text);
          await page.keyboard.press('Tab').catch(() => {});
          return true;
        }
      } catch {
        /* next */
      }
    }

    if (await this.fillByLabel(labelPatterns, text)) return true;

    const filled = await page.evaluate(
      ({ patternSources, fieldValue }) => {
        const patterns = patternSources.map((s) => new RegExp(s, 'i'));
        const matches = (label: string) => patterns.some((re) => re.test(label));

        for (const input of [...document.querySelectorAll('input:not([type=hidden]), textarea')]) {
          if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) continue;
          if (input.disabled) continue;
          const rect = input.getBoundingClientRect();
          if (rect.width < 20 || rect.height < 10) continue;

          const id = input.id;
          const labelEl = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
          const wrap = input.closest('div, label, section');
          const labelText = [
            labelEl?.textContent ?? '',
            input.getAttribute('aria-label') ?? '',
            input.placeholder ?? '',
            wrap?.querySelector('label, span')?.textContent ?? '',
          ]
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();

          if (!matches(labelText)) continue;

          input.scrollIntoView({ block: 'center' });
          input.focus();
          input.value = fieldValue;
          input.dispatchEvent(new InputEvent('input', { bubbles: true, data: fieldValue }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.blur();
          return true;
        }
        return false;
      },
      { patternSources: labelPatterns.map((p) => p.source), fieldValue: text },
    );

    return filled;
  }

  /** Fill Flipkart add-address form (PDP modal, addaddress page, or checkout). */
  private async fillFlipkartAddressForm(run: OrderRun): Promise<void> {
    const page = this.page!;
    console.log('[checkout-bot] Filling Flipkart address form from checkout data…');

    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await this.dismissFlipkartLocationPrompts();
    await this.dismissAddressPickerModals();

    await page
      .locator("text=/Add delivery address|Full Name \\(Required\\)/i")
      .first()
      .waitFor({ state: 'visible', timeout: 12000 })
      .catch(() => {});

    await this.fillFlipkartField([/full name/i, /^name$/i], run.addressFullName);

    const phoneVal = await this.readFieldValue([/phone/i, /mobile/i]);
    if (phoneVal.replace(/\D/g, '').length < 10) {
      await this.fillFlipkartField([/phone number/i, /phone/i, /mobile/i], run.addressMobile);
    }

    const pinVal = await this.readFieldValue([/pincode/i, /pin code/i]);
    if (pinVal.replace(/\D/g, '') !== run.pinCode.trim()) {
      await this.fillFlipkartField([/pincode/i, /pin code/i], run.pinCode);
      await page.waitForTimeout(2200);
    }

    let stateVal = '';
    let cityVal = '';
    for (let i = 0; i < 8; i++) {
      stateVal = await this.readFieldValue([/state/i]);
      cityVal = await this.readFieldValue([/city/i, /district/i, /town/i]);
      if (stateVal.trim() && cityVal.trim()) break;
      await page.waitForTimeout(700);
    }
    if (!stateVal.trim() || !cityVal.trim()) {
      console.warn('[checkout-bot] PIN auto-fill not fully visible yet (state/city). Continuing with remaining fields.');
    }
    await this.dismissAddressPickerModals();

    await this.fillFlipkartField(
      [/house no/i, /building name/i, /house.*building/i],
      run.fullAddress,
    );
    await this.fillFlipkartField(
      [/road name/i, /area.*colony/i, /road.*area/i, /^locality$/i],
      run.locality,
    );

    await this.selectHomeAddressType();
    await this.confirmFlipkartAddressSuggestion();
    await this.dismissAddressPickerModals();

    const house = await this.readFieldValue([/house no/i, /building name/i]);
    const road = await this.readFieldValue([/road name/i, /area.*colony/i]);
    console.log(
      `[checkout-bot] Address fill check — pin:${run.pinCode} state:${stateVal || run.addressState} city:${cityVal || run.addressCity} house:${house.slice(0, 20)} road:${road.slice(0, 20)}`,
    );

    if (!house.trim() || !road.trim()) {
      throw new Error(
        `Address fields empty after fill — house="${house.slice(0, 30)}" road="${road.slice(0, 30)}". Check Checkout form values.`,
      );
    }
  }

  /** Click Save / Save Address on Flipkart address form. */
  private async saveFlipkartAddress(): Promise<void> {
    const page = this.page!;
    await this.confirmFlipkartAddressSuggestion();
    await this.dismissAddressPickerModals();

    const house = await this.readFieldValue([/house no/i, /building name/i]);
    const locality = await this.readFieldValue([/road name/i, /area.*colony/i]);
    if (!house.trim() || !locality.trim()) {
      throw new Error(
        'Address form incomplete — House/Building and Road/Area fields must be filled in Checkout before Run',
      );
    }

    await this.clickFirst([
      'text=Save Address',
      'text=SAVE ADDRESS',
      'text=Save and Deliver Here',
      'text=Save & Deliver Here',
      'text=DELIVER HERE',
      'text=Deliver Here',
      'text=Save',
    ]);
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await this.randomDelay(800, 1200);
  }

  /** On account page, click any visible Add Address CTA variant. */
  private async clickAnyAddAddressButton(): Promise<boolean> {
    const page = this.page!;
    const addAddressText = /add\s+(a\s+new\s+)?address(es)?/i;
    console.log(`[checkout-bot] Add-address CTA search: start at ${page.url()}`);
    const formLikelyOpen = async (): Promise<boolean> =>
      (await this.isOnAddressForm()) ||
      (await page
        .locator("input[placeholder*='mobile' i], input[placeholder*='pincode' i], textarea[placeholder*='address' i]")
        .first()
        .isVisible({ timeout: 600 })
        .catch(() => false));

    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.locator("text=/Manage\\s+Addresses/i").first().waitFor({ state: 'visible', timeout: 4000 }).catch(() => {});

    const exactDiv = page.locator('div.cv8zZS', { hasText: /ADD A NEW ADDRESS/i }).first();
    try {
      if (await exactDiv.isVisible({ timeout: 1200 }).catch(() => false)) {
        console.log('[checkout-bot] Add-address CTA: found exact div.cv8zZS');
        await exactDiv.scrollIntoViewIfNeeded().catch(() => {});
        await exactDiv.click({ timeout: 3000, force: true }).catch(() => {});
        await page.waitForTimeout(250);
        if (await formLikelyOpen()) {
          console.log('[checkout-bot] Add-address CTA: opened form via div.cv8zZS click');
          return true;
        }
        const box = await exactDiv.boundingBox().catch(() => null);
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2).catch(() => {});
          await page.waitForTimeout(250);
          if (await formLikelyOpen()) {
            console.log('[checkout-bot] Add-address CTA: opened form via div.cv8zZS mouse click');
            return true;
          }
        }
      }
    } catch {
      // continue with other selectors
    }

    const explicitButtons: Array<{ label: string; loc: Locator }> = [
      { label: 'button:add addresses', loc: page.locator('button').filter({ hasText: /^\s*add\s+addresses?\s*$/i }).first() },
      { label: 'button:add a new address', loc: page.locator('button').filter({ hasText: /add\s+a\s+new\s+address/i }).first() },
      { label: 'link:add addresses', loc: page.locator('a').filter({ hasText: /^\s*add\s+addresses?\s*$/i }).first() },
      { label: 'role-button:add addresses', loc: page.locator("[role='button']").filter({ hasText: /add\s+addresses?/i }).first() },
    ];
    for (const entry of explicitButtons) {
      try {
        if (!(await entry.loc.isVisible({ timeout: 1200 }))) continue;
        console.log(`[checkout-bot] Add-address CTA: trying ${entry.label}`);
        await entry.loc.scrollIntoViewIfNeeded().catch(() => {});
        await entry.loc.click({ timeout: 2500, force: true });
        await page.waitForTimeout(250);
        if (await formLikelyOpen()) {
          console.log(`[checkout-bot] Add-address CTA: form opened via ${entry.label}`);
          return true;
        }
      } catch {
        // try next
      }
    }

    const roleButtons: Array<{ label: string; loc: Locator }> = [
      { label: 'getByRole button:add addresses', loc: page.getByRole('button', { name: /add\s+addresses?/i }).first() },
      { label: 'getByRole button:add new address', loc: page.getByRole('button', { name: /add\s+a\s+new\s+address/i }).first() },
      { label: 'getByRole link:add addresses', loc: page.getByRole('link', { name: /add\s+addresses?/i }).first() },
      { label: 'getByRole link:add new address', loc: page.getByRole('link', { name: /add\s+a\s+new\s+address/i }).first() },
    ];
    for (const entry of roleButtons) {
      try {
        if (!(await entry.loc.isVisible({ timeout: 1200 }))) continue;
        console.log(`[checkout-bot] Add-address CTA: trying ${entry.label}`);
        await entry.loc.scrollIntoViewIfNeeded().catch(() => {});
        await entry.loc.click({ timeout: 2500, force: true });
        await page.waitForTimeout(250);
        if (await formLikelyOpen()) {
          console.log(`[checkout-bot] Add-address CTA: form opened via ${entry.label}`);
          return true;
        }
      } catch {
        // try next strategy
      }
    }

    const inspectFallbacks: Array<{ label: string; loc: Locator }> = [
      { label: 'inspect:div.cv8zZS', loc: page.locator('div.cv8zZS').filter({ hasText: /add\s+a\s+new\s+address/i }).first() },
      { label: 'inspect:main div text', loc: page.locator('main div').filter({ hasText: addAddressText }).first() },
      { label: 'inspect:section div text', loc: page.locator('section div').filter({ hasText: addAddressText }).first() },
      { label: 'inspect:div.cvgYN2 text', loc: page.locator('div.cvgYN2').filter({ hasText: addAddressText }).first() },
      { label: 'inspect:div.gQbLYN text', loc: page.locator('div.gQbLYN').filter({ hasText: addAddressText }).first() },
      { label: 'inspect:span text', loc: page.locator('span').filter({ hasText: addAddressText }).first() },
      { label: 'inspect:text regex', loc: page.locator('text=/add\\s+(a\\s+new\\s+)?address(es)?/i').first() },
    ];
    for (const entry of inspectFallbacks) {
      try {
        if (!(await entry.loc.isVisible({ timeout: 1000 }).catch(() => false))) continue;
        console.log(`[checkout-bot] Add-address CTA: trying ${entry.label}`);
        await entry.loc.scrollIntoViewIfNeeded().catch(() => {});
        await entry.loc.click({ timeout: 2500, force: true }).catch(() => {});
        await page.waitForTimeout(300);
        if (await formLikelyOpen()) {
          console.log(`[checkout-bot] Add-address CTA: form opened via ${entry.label}`);
          return true;
        }

        const box = await entry.loc.boundingBox().catch(() => null);
        if (box) {
          await page.mouse.click(box.x + Math.max(8, box.width * 0.2), box.y + box.height / 2).catch(() => {});
          await page.waitForTimeout(300);
          if (await formLikelyOpen()) {
            console.log(`[checkout-bot] Add-address CTA: form opened via ${entry.label} mouse click`);
            return true;
          }
        }
      } catch {
        // try next strategy
      }
    }

    const selectors = [
      "xpath=//*[self::button or self::a or @role='button'][contains(translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADD A NEW ADDRESS')]",
      "xpath=//*[self::button or self::a or @role='button'][contains(translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADD ADDRESSES')]",
      "xpath=//*[self::button or self::a or @role='button'][contains(translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADD ADDRESS')]",
      "xpath=//*[contains(translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'MANAGE ADDRESSES')]/ancestor::*[self::div or self::section][1]//*[contains(translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADD') and contains(translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADDRESS')]",
      'text=ADD A NEW ADDRESS',
      'text=ADD ADDRESSES',
      'text=ADD ADDRESS',
      'text=Add a new address',
      'text=Add Addresses',
      'text=Add Address',
    ];
    for (const sel of selectors) {
      try {
        const loc = page.locator(sel).first();
        if (!(await loc.isVisible({ timeout: 1000 }).catch(() => false))) continue;
        console.log(`[checkout-bot] Add-address CTA: trying selector ${sel}`);
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        await loc.click({ timeout: 2500, force: true });
        await page.waitForTimeout(250);
        if (await formLikelyOpen()) {
          console.log(`[checkout-bot] Add-address CTA: form opened via selector ${sel}`);
          return true;
        }
        const box = await loc.boundingBox();
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2).catch(() => {});
          await page.waitForTimeout(250);
          if (await formLikelyOpen()) {
            console.log(`[checkout-bot] Add-address CTA: form opened via selector mouse click ${sel}`);
            return true;
          }
        }
      } catch {
        // try next strategy
      }
    }

    const clickedByJs = await page
      .evaluate(() => {
        const visible = (el: Element): el is HTMLElement => {
          if (!(el instanceof HTMLElement)) return false;
          const s = window.getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || s.pointerEvents === 'none') return false;
          const r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 18;
        };
        const textOf = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        const isMatch = (t: string) => /add\s+(a\s+new\s+)?address(es)?/i.test(t);
        const pickClickable = (el: Element): HTMLElement | null => {
          let cur: Element | null = el;
          for (let i = 0; i < 6 && cur; i++) {
            if (cur instanceof HTMLElement) {
              const tag = cur.tagName.toLowerCase();
              const role = (cur.getAttribute('role') ?? '').toLowerCase();
              const cls = typeof cur.className === 'string' ? cur.className : '';
              if (tag === 'button' || tag === 'a' || role === 'button') return cur;
              if (/btn|button|action|cta/i.test(cls)) return cur;
            }
            cur = cur.parentElement;
          }
          return el instanceof HTMLElement ? el : null;
        };

        const byExactClass = document.querySelector('div.cv8zZS');
        if (byExactClass && visible(byExactClass)) {
          const target = pickClickable(byExactClass) ?? byExactClass;
          target.scrollIntoView({ block: 'center', behavior: 'instant' });
          target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
          target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          target.click();
          return true;
        }

        const nodes = [...document.querySelectorAll('*')].filter((el) => visible(el) && isMatch(textOf(el)));
        const target = nodes.map(pickClickable).find((el): el is HTMLElement => !!el && visible(el));
        if (!target) return false;

        target.scrollIntoView({ block: 'center', behavior: 'instant' });
        target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        target.click();
        return true;
      })
      .catch(() => false);

    if (clickedByJs) {
      await page.waitForTimeout(300);
      if (await formLikelyOpen()) {
        console.log('[checkout-bot] Add-address CTA: form opened via JS fallback');
        return true;
      }
      console.warn('[checkout-bot] Add-address CTA: JS click fired but form not detected');
    }

    // Last resort: try known address-form endpoints if CTA click did not open it.
    const directAddressUrls = [
      'https://www.flipkart.com/account/addresses/addaddress',
      'https://www.flipkart.com/account/addresses/changeShippingAddress',
      'https://www.flipkart.com/account/addresses?addAddress=true',
    ];
    for (const url of directAddressUrls) {
      console.warn(`[checkout-bot] Add-address CTA: trying direct form URL ${url}`);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(250);
      if (await formLikelyOpen()) {
        console.log(`[checkout-bot] Add-address CTA: form opened via direct URL ${url}`);
        return true;
      }
    }

    console.error('[checkout-bot] Add-address CTA: all strategies failed');
    return false;
  }

  /** Exact account-address flow (same as recorded Playwright script) with graceful fallback. */
  private async addAddressUsingRecordedSelectors(run: OrderRun): Promise<boolean> {
    const page = this.page!;
    console.log(`[checkout-bot] Recorded address flow: start at ${page.url()}`);
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.locator("text=/Manage\\s+Addresses/i").first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});

    const clickTargets: Array<{ label: string; loc: Locator }> = [
      { label: 'div.cv8zZS exact', loc: page.locator('div.cv8zZS', { hasText: /ADD A NEW ADDRESS/i }).first() },
      { label: 'text exact uppercase', loc: page.getByText('ADD A NEW ADDRESS', { exact: true }).first() },
      { label: 'text exact titlecase', loc: page.getByText('Add a new address', { exact: true }).first() },
      { label: 'text regex add new address', loc: page.locator("text=/add\\s+a\\s+new\\s+address/i").first() },
    ];
    let opened = false;
    for (const entry of clickTargets) {
      try {
        if (!(await entry.loc.isVisible({ timeout: 1200 }).catch(() => false))) continue;
        console.log(`[checkout-bot] Recorded address flow: clicking target ${entry.label}`);
        await entry.loc.scrollIntoViewIfNeeded().catch(() => {});
        await entry.loc.click({ timeout: 3000, force: true });
        await page.waitForTimeout(250);
        if (await page.locator('input[name="name"]').first().isVisible({ timeout: 2000 }).catch(() => false)) {
          opened = true;
          console.log(`[checkout-bot] Recorded address flow: form opened via ${entry.label}`);
          break;
        }
      } catch {
        // try next click target
      }
    }
    if (!opened) {
      console.warn('[checkout-bot] Recorded address flow: add-new-address click did not open form');
      return false;
    }

    console.log('[checkout-bot] Recorded address flow: filling input[name="name"]');
    await page.locator('input[name="name"]').first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('input[name="name"]').first().fill(run.addressFullName).catch(() => {});

    console.log('[checkout-bot] Recorded address flow: filling input[name="phone"]');
    await page.locator('input[name="phone"]').first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('input[name="phone"]').first().fill(run.addressMobile).catch(() => {});

    console.log('[checkout-bot] Recorded address flow: filling input[name="pincode"]');
    await page.locator('input[name="pincode"]').first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('input[name="pincode"]').first().fill(run.pinCode).catch(() => {});
    await page.waitForTimeout(1800);

    const line2 = (run.locality || run.addressCity || '').trim();
    if (line2) {
      console.log('[checkout-bot] Recorded address flow: filling input[name="addressLine2"]');
      await page.locator('input[name="addressLine2"]').first().click({ timeout: 3000 }).catch(() => {});
      await page.locator('input[name="addressLine2"]').first().fill(line2).catch(() => {});
    }

    const line1 = (run.fullAddress || '').trim();
    if (line1) {
      console.log('[checkout-bot] Recorded address flow: filling textarea[name="addressLine1"]');
      await page.locator('textarea[name="addressLine1"]').first().click({ timeout: 3000 }).catch(() => {});
      await page.locator('textarea[name="addressLine1"]').first().fill(line1).catch(() => {});
    }

    await this.selectHomeAddressType();
    await this.confirmFlipkartAddressSuggestion();
    await this.dismissAddressPickerModals();

    const saveTargets = [
      page.getByRole('button', { name: /^Save$/i }).first(),
      page.getByRole('button', { name: /Save Address/i }).first(),
      page.locator('text=Save').first(),
    ];
    for (const save of saveTargets) {
      try {
        if (!(await save.isVisible({ timeout: 1200 }).catch(() => false))) continue;
        console.log('[checkout-bot] Recorded address flow: clicking Save');
        await save.click({ timeout: 4000, force: true });
        await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(700);
        console.log('[checkout-bot] Recorded address flow: save click completed');
        return true;
      } catch {
        // try next save button
      }
    }
    console.warn('[checkout-bot] Recorded address flow: Save button not clicked');
    return false;
  }

  /** True when Flipkart add-address form fields are on screen. */
  private async isAddAddressFormVisible(): Promise<boolean> {
    const page = this.page!;
    const signals = [
      'input[name="name"]',
      'input[name="phone"]',
      'input[name="pincode"]',
      'textarea[name="addressLine1"]',
      'input[name="addressLine2"]',
    ];
    for (const sel of signals) {
      if (await page.locator(sel).first().isVisible({ timeout: 400 }).catch(() => false)) return true;
    }
    return page
      .getByText(/Full Name|Save Address|10-digit mobile|Pincode/i)
      .first()
      .isVisible({ timeout: 400 })
      .catch(() => false);
  }

  /** Open Flipkart add-address form (direct URL, then CTA click on list page). */
  private async openAddAddressForm(): Promise<boolean> {
    const page = this.page!;

    if (await this.isAddAddressFormVisible()) return true;

    const directUrls = [
      'https://www.flipkart.com/account/addresses/addaddress',
      'https://www.flipkart.com/checkout/changeShippingAddress/add?source=vas',
      'https://www.flipkart.com/account/addresses?addAddress=true',
    ];
    for (const url of directUrls) {
      console.log(`[checkout-bot] Address form: trying direct URL ${url}`);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1200);
      if (await this.isAddAddressFormVisible()) {
        console.log('[checkout-bot] Address form: opened via direct URL');
        return true;
      }
    }

    console.log('[checkout-bot] Address form: opening list page for CTA click');
    await page.goto(POST_LOGIN_LANDING_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(2000);
    await page.bringToFront().catch(() => {});

    await page
      .locator('div.cv8zZS, text=ADD A NEW ADDRESS, text=ADD ADDRESSES')
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .catch(() => {});

    for (let attempt = 1; attempt <= 6; attempt++) {
      console.log(`[checkout-bot] Address CTA: attempt ${attempt}/6`);
      if (await this.clickAddNewAddressCta()) return true;
      await page.waitForTimeout(900);
    }

    return false;
  }

  /**
   * After login: open /account/addresses → click ADD A NEW ADDRESS → fill + save.
   */
  async addAddressFromCheckoutData(ctx: OrderRunContext): Promise<void> {
    const { run } = ctx;
    const page = this.page!;

    console.log(`[checkout-bot] Address flow: start for run ${run.id}`);
    await this.callbacks.onStatusChange(OrderRunStatus.LoggingIn, {
      step: 'address_add_start',
      url: POST_LOGIN_LANDING_URL,
    });

    await page.bringToFront().catch(() => {});
    const opened = await this.openAddAddressForm();
    if (!opened) {
      throw new Error('Could not open add-address form (CTA click + direct URL both failed)');
    }
    console.log(`[checkout-bot] Address flow: form open at ${page.url()}`);

    // Same sequence as Playwright codegen recording
    await page.locator('input[name="name"]').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('input[name="name"]').click();
    await page.locator('input[name="name"]').fill(run.addressFullName);
    await page.locator('input[name="phone"]').click();
    await page.locator('input[name="phone"]').fill(run.addressMobile);
    await page.locator('input[name="pincode"]').click();
    await page.locator('input[name="pincode"]').fill(run.pinCode);
    await page.waitForTimeout(1800);

    const line2 = (run.locality || run.addressCity || '').trim();
    if (line2) {
      await page.locator('input[name="addressLine2"]').click();
      await page.locator('input[name="addressLine2"]').fill(line2);
    }
    const line1 = (run.fullAddress || '').trim();
    if (line1) {
      await page.locator('textarea[name="addressLine1"]').click();
      await page.locator('textarea[name="addressLine1"]').fill(line1);
    }

    await page
      .locator('form, [role="dialog"]')
      .getByText('Home', { exact: true })
      .first()
      .click({ timeout: 2000 })
      .catch(() => {});

    console.log('[checkout-bot] Address flow: clicking Save');
    await page.getByRole('button', { name: 'Save' }).click({ timeout: 10000 });
    await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);

    await this.callbacks.onStatusChange(OrderRunStatus.LoggingIn, {
      step: 'address_saved',
      url: page.url(),
    });
    console.log('[checkout-bot] Address flow: done');
  }

  /**
   * Phase 2: product URL → Buy / Add to cart → cart/checkout → address → GST → advance.
   */
  async proceedToProductAndSelectDeliveryAddress(
    ctx: OrderRunContext,
  ): Promise<{ cartTotal: number; deliveryDate: Date | null }> {
    const page = this.page!;
    if (await this.isAwaitingOtp()) {
      throw new Error('Still on OTP screen — login must finish before product page');
    }

    console.log(`[checkout-bot] Phase 2 start — product ${ctx.run.productUrl}`);
    await page.bringToFront().catch(() => {});

    const { cartTotal, deliveryDate } = await this.addToCartAndValidate(ctx);
    await this.ensureShippingAddress(ctx);
    await this.ensureGstDetails(ctx);
    await this.advanceToPaymentOrOffers(ctx);

    await this.callbacks.onStatusChange(OrderRunStatus.InCart, {
      step: 'checkout_ready',
      url: page.url(),
      cartTotal,
    });
    console.log(`[checkout-bot] Phase 2 done — on ${page.url()}`);
    return { cartTotal, deliveryDate };
  }

  /**
   * Hard-click Flipkart CTA:
   * <div class="cv8zZS">…ADD A NEW ADDRESS</div>
   */
  private async clickAddNewAddressCta(): Promise<boolean> {
    const page = this.page!;

    const tryClickLocator = async (label: string, loc: Locator): Promise<boolean> => {
      try {
        if (!(await loc.isVisible({ timeout: 1200 }).catch(() => false))) {
          console.log(`[checkout-bot] Address CTA: not visible — ${label}`);
          return false;
        }
        console.log(`[checkout-bot] Address CTA: clicking — ${label}`);
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        await loc.click({ timeout: 4000, force: true }).catch(async () => {
          const box = await loc.boundingBox();
          if (!box) throw new Error('no box');
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        });
        await page.waitForTimeout(600);
        if (await this.isAddAddressFormVisible()) {
          console.log(`[checkout-bot] Address CTA: form opened via ${label}`);
          return true;
        }
        console.warn(`[checkout-bot] Address CTA: clicked ${label} but form not visible yet`);
      } catch (err) {
        console.warn(`[checkout-bot] Address CTA: ${label} failed — ${err instanceof Error ? err.message : err}`);
      }
      return false;
    };

    // 1) Exact class from Flipkart inspect (highest priority)
    if (await tryClickLocator('div.cv8zZS', page.locator('div.cv8zZS').filter({ hasText: /ADD A NEW ADDRESS/i }).first())) {
      return true;
    }

    // 2) Codegen-style text click (substring match — works with icon + text in same div)
    if (await tryClickLocator('getByText ADD A NEW ADDRESS', page.getByText('ADD A NEW ADDRESS').first())) {
      return true;
    }
    for (const label of ['ADD ADDRESSES', 'Add a new address', 'Add Addresses', 'ADD ADDRESS']) {
      if (await tryClickLocator(`getByText("${label}")`, page.getByText(label).first())) {
        return true;
      }
    }

    // 3) Native DOM events (React often needs pointerdown/up, not only .click())
    console.log('[checkout-bot] Address CTA: native pointer events on CTA');
    const clicked = await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toUpperCase();
        const isCta = (t: string) =>
          t === 'ADD A NEW ADDRESS' || t === 'ADD ADDRESSES' || t === 'ADD ADDRESS';

        const fire = (el: HTMLElement) => {
          const opts: MouseEventInit = { bubbles: true, cancelable: true, view: window };
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
          el.dispatchEvent(new PointerEvent('pointerdown', opts));
          el.dispatchEvent(new MouseEvent('mousedown', opts));
          el.dispatchEvent(new PointerEvent('pointerup', opts));
          el.dispatchEvent(new MouseEvent('mouseup', opts));
          el.dispatchEvent(new MouseEvent('click', opts));
          el.click();
        };

        // Prefer exact Flipkart class from inspect
        const byClass = [...document.querySelectorAll('div.cv8zZS')].find((el) =>
          /ADD A NEW ADDRESS/i.test(el.textContent ?? ''),
        );
        if (byClass instanceof HTMLElement) {
          fire(byClass);
          return 'div.cv8zZS';
        }

        const nodes = [...document.querySelectorAll('div, span, a, button, [role="button"]')];
        let best: HTMLElement | null = null;
        let bestLen = Infinity;
        for (const el of nodes) {
          if (!(el instanceof HTMLElement)) continue;
          const text = norm(el.textContent ?? '');
          if (!isCta(text)) continue;
          if (text.length > 40) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width < 40 || rect.height < 16) continue;
          if (text.length < bestLen) {
            best = el;
            bestLen = text.length;
          }
        }
        if (!best) return '';
        fire(best);
        return best.tagName + '.' + (typeof best.className === 'string' ? best.className : '');
      })
      .catch(() => '');

    if (clicked) {
      console.log(`[checkout-bot] Address CTA: native fire on ${clicked}`);
      await page.waitForTimeout(800);
      if (await this.isAddAddressFormVisible()) return true;
    }

    // 4) Soft regex force click
    if (
      await tryClickLocator(
        'soft regex ADD ADDRESS',
        page.getByText(/ADD\s+(A\s+NEW\s+)?ADDRESS(ES)?/i).first(),
      )
    ) {
      return true;
    }

    console.error('[checkout-bot] Address CTA: all click methods failed');
    return false;
  }

  /** Open "Select delivery location" on product page (Delivery details section). */
  private async openSelectDeliveryLocationOnPdp(): Promise<boolean> {
    const page = this.page!;
    await page.evaluate(() => {
      const el = [...document.querySelectorAll('*')].find((n) =>
        /delivery details|location not set|select delivery location/i.test(n.textContent ?? ''),
      );
      el?.scrollIntoView({ behavior: 'instant', block: 'center' });
    }).catch(() => {});
    await page.waitForTimeout(400);

    const selectors = [
      "xpath=//*[contains(.,'Location not set')]/following::*[contains(.,'Select delivery location')][1]",
      "xpath=//*[contains(.,'Delivery details') or contains(.,'Delivery Details')]/following::*[contains(.,'Select delivery location')][1]",
      'text=Select delivery location',
      'text=Select delivery address',
    ];
    for (const sel of selectors) {
      const loc = page.locator(`main ${sel}, [class*="buy-box"] ${sel}, [class*="BuyBox"] ${sel}, ${sel}`).first();
      if (await loc.isVisible({ timeout: 1500 }).catch(() => false)) {
        await loc.click({ timeout: 5000 });
        await page.waitForTimeout(700);
        if (this.isBlockedFlipkartPage(page.url())) {
          await page.goBack({ timeout: 5000, waitUntil: 'domcontentloaded' }).catch(() => {});
        }
        return true;
      }
    }
    return false;
  }

  /** Product URL encodes color/variant — go straight to that SKU, no swatch clicks. */
  private async applyProductOptions(run: OrderRun): Promise<void> {
    console.log('[checkout-bot] Using exact product URL for SKU (no color/variant selection on page)');
  }

  /** Scroll bank-offers into view — no expand clicks (they often hit footer/help links). */
  private async scrollBankOffersIntoView(): Promise<void> {
    const page = this.page!;
    await page.evaluate(() => {
      const main =
        document.querySelector('[class*="buy-box"], [class*="BuyBox"], main, #container') ??
        document.body;
      const el = [...main.querySelectorAll('*')].find((n) =>
        /apply offers for maximum savings|bank offers|lowest price for you/i.test(n.textContent ?? ''),
      );
      el?.scrollIntoView({ behavior: 'instant', block: 'center' });
    }).catch(() => {});
    await page.waitForTimeout(500);
  }

  /** Scrape visible bank/card/UPI Apply offers on the product page. */
  private async scrapeProductPageBankOffers(_productUrl: string): Promise<BankOfferOption[]> {
    const page = this.page!;
    await this.scrollBankOffersIntoView();

    const offers = await page.evaluate(() => {
      const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
      const parseDiscount = (text: string): number => {
        const amounts = [...text.matchAll(/₹\s*([\d,]+)/g)].map((m) =>
          parseInt(m[1].replace(/,/g, ''), 10),
        );
        return amounts.length ? Math.max(...amounts) : 0;
      };

      const results: { index: number; label: string; discount: number; bestValue: boolean }[] = [];
      const applyBtns = [...document.querySelectorAll('button, [role="button"]')].filter(
        (b) => norm(b.textContent ?? '') === 'Apply',
      );

      for (const btn of applyBtns) {
        let block: Element | null = btn.parentElement;
        for (let i = 0; i < 6 && block; i++) {
          const t = norm(block.textContent ?? '');
          if (t.length > 30 && /card|bank|upi|cashback|axis|hdfc|sbi|paytm|emi/i.test(t)) {
            const discount = parseDiscount(t);
            if (discount > 0 || /card|bank|upi/i.test(t)) {
              results.push({
                index: results.length,
                label: t.slice(0, 140),
                discount,
                bestValue: /best value/i.test(t),
              });
            }
            break;
          }
          block = block.parentElement;
        }
      }

      // Deduplicate by label prefix
      const deduped: typeof results = [];
      const seen = new Set<string>();
      for (const o of results) {
        const key = o.label.slice(0, 60);
        if (seen.has(key)) continue;
        seen.add(key);
        deduped.push({ ...o, index: deduped.length });
      }
      return deduped;
    });

    return offers.map((o, i) => ({ ...o, index: i }));
  }

  /** Click Apply on the offer row matching bank name / scraped label. */
  private async clickBankOfferApply(offer: BankOfferOption, bankName?: string): Promise<boolean> {
    const page = this.page!;
    const clicked = await page.evaluate(
      ({ target, bankHint }) => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const hint = (bankHint ?? '').toLowerCase();
        const applies = [...document.querySelectorAll('button, [role="button"]')].filter(
          (b) => norm(b.textContent ?? '') === 'Apply',
        );

        type Row = { btn: HTMLElement; text: string; score: number };
        const rows: Row[] = [];

        for (const btn of applies) {
          let block: Element | null = btn.parentElement;
          for (let i = 0; i < 8 && block; i++) {
            const t = norm(block.textContent ?? '');
            if (t.length > 25 && /card|bank|upi|cashback|axis|hdfc|sbi|paytm|emi/i.test(t)) {
              let score = 0;
              if (t.slice(0, 80) === target.label.slice(0, 80)) score += 100;
              if (t.includes(target.label.slice(0, 40))) score += 80;
              if (hint && t.toLowerCase().includes(hint)) score += 200;
              hint.split(/\s+/).forEach((w) => {
                if (w.length >= 2 && t.toLowerCase().includes(w)) score += 60;
              });
              rows.push({ btn: btn as HTMLElement, text: t, score });
              break;
            }
            block = block.parentElement;
          }
        }

        rows.sort((a, b) => b.score - a.score);
        const best = rows[0];
        if (!best || best.score < 40) return false;
        best.btn.scrollIntoView({ behavior: 'instant', block: 'center' });
        best.btn.click();
        return true;
      },
      { target: offer, bankHint: bankName ?? '' },
    );

    if (clicked) {
      await page.waitForTimeout(600);
      console.log(`[checkout-bot] Applied bank offer: ${offer.label.slice(0, 80)} (₹${offer.discount})`);
    }
    return clicked;
  }

  /** Build search tokens from checkout Bank Name (+ linked card bank as fallback). */
  private bankMatchTokens(run: OrderRun, card: Card | null): string[] {
    const raw = (run.bankName?.trim() || (card ? `${card.bank} ${card.cardName}` : '')).toLowerCase();
    if (!raw) return [];

    const tokens = new Set<string>();
    for (const part of raw.split(/[\s,/+-]+/)) {
      if (part.length >= 2) tokens.add(part);
    }

    const aliases: [RegExp, string[]][] = [
      [/axis/i, ['axis', 'flipkart axis']],
      [/hdfc/i, ['hdfc']],
      [/sbi|state bank/i, ['sbi', 'state bank']],
      [/icici/i, ['icici']],
      [/paytm|upi/i, ['paytm', 'upi']],
      [/kotak/i, ['kotak']],
      [/idfc/i, ['idfc']],
      [/flipkart/i, ['flipkart']],
    ];
    for (const [re, words] of aliases) {
      if (re.test(raw)) words.forEach((w) => tokens.add(w));
    }
    return [...tokens];
  }

  private scoreBankOfferMatch(offer: BankOfferOption, run: OrderRun, card: Card | null): number {
    const lab = offer.label.toLowerCase();
    let score = offer.discount;
    if (offer.bestValue) score += 30;

    const tokens = this.bankMatchTokens(run, card);
    if (tokens.length) {
      for (const t of tokens) {
        if (lab.includes(t)) score += 500;
      }
      if (tokens.some((t) => lab.includes(t))) score += 200;
    } else if (run.paymentOption === PaymentOption.COD) {
      if (/paytm|upi|phonepe|google pay|cashback/i.test(lab)) score += 500;
    }

    if (run.paymentOption === PaymentOption.Card && card && !run.bankName?.trim()) {
      const bank = `${card.bank} ${card.cardName} ${card.cardType}`.toLowerCase();
      if (/axis/i.test(bank) && /axis/i.test(lab)) score += 500;
      if (/sbi|state bank/i.test(bank) && /sbi|state bank/i.test(lab)) score += 500;
      if (/hdfc/i.test(bank) && /hdfc/i.test(lab)) score += 500;
      if (/icici/i.test(bank) && /icici/i.test(lab)) score += 500;
      if (/flipkart/i.test(bank) && /flipkart/i.test(lab)) score += 200;
      if (/credit/i.test(bank) && /credit/i.test(lab)) score += 150;
      if (/debit/i.test(bank) && /debit/i.test(lab)) score += 150;
    }

    return score;
  }

  /**
   * Pick bank/UPI offer matching checkout payment (card bank → Axis/SBI/HDFC etc.; COD → UPI/cashback).
   */
  private pickBankOfferForPayment(
    offers: BankOfferOption[],
    run: OrderRun,
    card: Card | null,
  ): BankOfferOption | null {
    if (!offers.length) return null;
    return [...offers].sort(
      (a, b) => this.scoreBankOfferMatch(b, run, card) - this.scoreBankOfferMatch(a, run, card),
    )[0];
  }

  /**
   * Auto-apply best bank offer on PDP when checkbox is on.
   * No manual wait — avoids 3-min timeout stuck on wrong pages.
   */
  private async handleProductPageBankOffers(ctx: OrderRunContext): Promise<void> {
    const { run } = ctx;
    const card = ctx.run.card;
    const page = this.page!;

    if (!run.applyBankOffers) {
      console.log('[checkout-bot] Bank offers skipped (Apply bank offers off)');
      return;
    }

    await this.recoverToProductPage(run.productUrl, 'before bank offers');
    console.log('[checkout-bot] Scanning bank offers on product page…');

    const offers = await this.scrapeProductPageBankOffers(run.productUrl);
    if (!offers.length) {
      console.warn('[checkout-bot] No bank offers visible — continuing to Buy Now');
      return;
    }

    await this.recoverToProductPage(run.productUrl, 'after bank offers scrape');

    offers.sort((a, b) => b.discount - a.discount);
    offers.forEach((o, i) => {
      o.index = i;
    });

    const chosen = this.pickBankOfferForPayment(offers, run, card)!;
    const bankLabel = run.bankName?.trim() || card?.bank || 'auto';
    console.log(
      `[checkout-bot] Applying bank offer for "${bankLabel}": ${chosen.label.slice(0, 70)} (₹${chosen.discount})`,
    );

    const applied = await this.clickBankOfferApply(chosen, run.bankName?.trim());
    if (!applied) {
      console.warn('[checkout-bot] Could not click Apply on PDP — offers may apply at checkout');
    }

    await this.recoverToProductPage(run.productUrl, 'after bank offer apply');
  }

  /** Dismiss cart modals that block Place Order (out-of-stock items, add-to-cart popup, etc.). */
  private async dismissCartBlockers(): Promise<void> {
    const page = this.page!;
    await this.dismissAddToCartModal();

    const unavailable = page.getByText(/few items are unavailable|unavailable for checkout/i).first();
    if (await unavailable.isVisible({ timeout: 800 }).catch(() => false)) {
      console.log('[checkout-bot] Cart: dismissing unavailable-items modal');
      const continued =
        (await page.getByRole('button', { name: /yes,\s*continue/i }).first().click({ timeout: 3000 }).then(() => true).catch(() => false)) ||
        (await page.getByText(/^yes,\s*continue$/i).first().click({ timeout: 2000 }).then(() => true).catch(() => false)) ||
        (await this.clickFirst(['text=Yes, Continue', 'text=YES, CONTINUE', 'text=Continue'], 2000));
      if (continued) {
        await page.waitForTimeout(500);
      }
    }

    await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const modals = [...document.querySelectorAll('div, section, [role="dialog"]')].filter((el) => {
          const t = norm(el.textContent ?? '');
          return /unavailable for checkout|few items are unavailable/i.test(t) && t.length < 800;
        });
        for (const modal of modals) {
          const btn = [...modal.querySelectorAll('button, [role="button"], div, span')].find((el) =>
            /yes,\s*continue|^continue$/i.test(norm(el.textContent ?? '')),
          ) as HTMLElement | undefined;
          btn?.click();
        }
      })
      .catch(() => {});
    await page.waitForTimeout(250);
  }

  /** Click yellow Place order on /viewcart (after clearing blockers). */
  private async clickPlaceOrderOnCart(): Promise<boolean> {
    const page = this.page!;
    await this.dismissCartBlockers();
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button, [role="button"]')].find((el) =>
        /place order/i.test((el.textContent ?? '').replace(/\s+/g, ' ').trim()),
      ) as HTMLElement | undefined;
      btn?.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await page.waitForTimeout(200);

    const targets: Array<{ label: string; loc: Locator }> = [
      { label: 'role Place order', loc: page.getByRole('button', { name: /^place order$/i }).first() },
      { label: 'text Place Order', loc: page.getByText(/^place order$/i).first() },
      { label: 'text PLACE ORDER', loc: page.getByText(/^place order$/i).first() },
    ];
    for (const t of targets) {
      try {
        if (!(await t.loc.isVisible({ timeout: 1200 }).catch(() => false))) continue;
        console.log(`[checkout-bot] Cart: clicking ${t.label}`);
        await t.loc.scrollIntoViewIfNeeded().catch(() => {});
        await t.loc.click({ timeout: 5000, force: true });
        await page.waitForTimeout(600);
        if (/checkout|buyflow|address|payment|confirm/i.test(page.url())) return true;
        const body = await page.locator('body').innerText().catch(() => '');
        if (/deliver here|order summary|payment|gst|business purchase/i.test(body)) return true;
      } catch {
        /* next */
      }
    }

    return this.clickFirst(
      ['text=Place Order', 'text=PLACE ORDER', 'text=Continue', 'text=CONTINUE'],
      4000,
    );
  }

  /** Click through order-summary / offers until payment options or max steps. */
  private async advanceToPaymentOrOffers(ctx: OrderRunContext): Promise<void> {
    const page = this.page!;
    const { run } = ctx;
    await this.callbacks.onStatusChange(OrderRunStatus.InCart, { step: 'advancing_checkout' });

    if (run.applyBankOffers || run.couponCode?.trim()) {
      await this.applyOffers(ctx).catch((err) => {
        console.warn('[checkout-bot] Offers step skipped:', err instanceof Error ? err.message : err);
      });
    }

    await this.ensureOnPaymentPage(12);
    console.log(`[checkout-bot] Checkout advanced — url=${page.url()}`);
  }

  /** Close "Hooray! item added to cart" modal so flow can continue. */
  private async dismissAddToCartModal(): Promise<void> {
    const page = this.page!;
    const modalOpen = await page
      .locator("xpath=//*[contains(.,'added to the cart') or contains(.,'added to cart')]")
      .first()
      .isVisible({ timeout: 1500 })
      .catch(() => false);
    if (!modalOpen) return;

    console.log('[checkout-bot] Dismissing add-to-cart modal…');
    if (
      await this.clickFirst(['text=Go to Cart', 'text=GO TO CART', 'text=View Cart', 'text=VIEW CART'], 2000)
    ) {
      await page.waitForTimeout(400);
      return;
    }
    const closeSelectors = [
      '[aria-label="Close"]',
      "xpath=//*[contains(.,'added to the cart')]/ancestor::div//button[@aria-label='Close']",
      "xpath=//button[normalize-space()='✕' or normalize-space()='×']",
      'button[class*="close" i]',
    ];
    for (const sel of closeSelectors) {
      if (await page.locator(sel).first().click({ timeout: 1200 }).then(() => true).catch(() => false)) break;
    }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(200);
  }

  private async waitForPurchaseNavigation(): Promise<'checkout' | 'cart' | null> {
    const page = this.page!;
    await Promise.race([
      page.waitForURL(/checkout|buyflow|address|payment|confirm/i, { timeout: 10000 }),
      page.locator("text=/added to cart|hooray|1 item/i").first().waitFor({ state: 'visible', timeout: 10000 }),
      page.waitForTimeout(3500),
    ]).catch(() => {});

    if (/checkout|buyflow|address|payment|confirm/i.test(page.url())) {
      console.log('[checkout-bot] Checkout flow started');
      return 'checkout';
    }
    await this.dismissAddToCartModal();
    if (/viewcart/i.test(page.url())) return 'cart';
    const added = await page
      .locator("text=/added to cart|hooray|1 item/i")
      .first()
      .isVisible({ timeout: 1500 })
      .catch(() => false);
    if (added) return 'cart';
    return null;
  }

  /**
   * Find Flipkart sticky buy bar CTA — text is split across div[dir="auto"] nodes.
   * Returns viewport coordinates for a real pointer click.
   */
  private async findFlipkartBuyNowTarget(): Promise<{
    x: number;
    y: number;
    label: string;
  } | null> {
    const page = this.page!;
    return page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const aggregateText = (root: Element): string => {
          const parts = [...root.querySelectorAll('div[dir="auto"]')]
            .map((d) => norm(d.textContent ?? ''))
            .filter(Boolean);
          if (parts.length >= 2) return norm(parts.join(''));
          return norm((root as HTMLElement).innerText ?? root.textContent ?? '');
        };

        const isBuyNow = (t: string) => /buy now at/i.test(t) && /₹[\d,]+/.test(t);
        const isPurchase = (t: string) =>
          isBuyNow(t) ||
          /buy at ₹[\d,]+/i.test(t) ||
          /^buy now$/i.test(t) ||
          /^add to cart$/i.test(t);

        type Cand = { el: HTMLElement; score: number; label: string };
        const candidates: Cand[] = [];

        for (const el of [...document.querySelectorAll('div, button, [role="button"], a')] as HTMLElement[]) {
          if (el.closest('header, nav')) continue;
          const label = aggregateText(el);
          if (!isPurchase(label)) continue;
          if (/similar products|combo|bundle|frequently bought/i.test(label)) continue;
          if (/buy with emi/i.test(label) && !isBuyNow(label)) continue;

          const rect = el.getBoundingClientRect();
          if (rect.width < 60 || rect.height < 22) continue;

          let score = isBuyNow(label) ? 130 : /buy at ₹/i.test(label) ? 120 : /buy now/i.test(label) ? 100 : 80;

          if (rect.bottom >= window.innerHeight - 6 && rect.top > window.innerHeight * 0.4) score += 120;
          if (rect.left > window.innerWidth * 0.42) score += 25;

          let cur: HTMLElement | null = el;
          for (let i = 0; i < 8 && cur; i++) {
            const st = window.getComputedStyle(cur);
            if (st.position === 'fixed' || st.position === 'sticky') score += 40;
            const bg = st.backgroundColor;
            const m = bg.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
            if (m) {
              const r = Number(m[1]);
              const g = Number(m[2]);
              const b = Number(m[3]);
              if (r > 220 && g > 160 && b < 80) score += 50;
            }
            cur = cur.parentElement;
          }

          candidates.push({ el, score, label });
        }

        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        if (!best) return null;

        const clickEl =
          (best.el.closest('button, [role="button"], a, [tabindex]') as HTMLElement | null) ?? best.el;
        clickEl.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = clickEl.getBoundingClientRect();
        return {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          label: best.label.slice(0, 60),
        };
      })
      .catch(() => null);
  }

  /** Real pointer click — Flipkart RN-web ignores plain element.click(). */
  private async clickFlipkartBuyNowPointer(target: { x: number; y: number; label: string }): Promise<void> {
    const page = this.page!;
    await page.mouse.move(target.x, target.y);
    await page.mouse.down();
    await page.mouse.up();
    await page
      .evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        if (!(el instanceof HTMLElement)) return;
        const opts: MouseEventInit = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y };
        el.dispatchEvent(new PointerEvent('pointerdown', opts));
        el.dispatchEvent(new MouseEvent('mousedown', opts));
        el.dispatchEvent(new PointerEvent('pointerup', opts));
        el.dispatchEvent(new MouseEvent('mouseup', opts));
        el.dispatchEvent(new MouseEvent('click', opts));
      }, { x: target.x, y: target.y })
      .catch(() => {});
  }

  /**
   * Flipkart sticky buy bar splits label across many div[dir="auto"] nodes.
   * Uses coordinate pointer click for reliable React handler activation.
   */
  private async clickFlipkartSplitBuyNowButton(): Promise<'cart' | 'checkout' | null> {
    const page = this.page!;

    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(350);

    for (let attempt = 1; attempt <= 3; attempt++) {
      const target = await this.findFlipkartBuyNowTarget();
      if (!target) break;

      console.log(
        `[checkout-bot] Buy Now pointer click (attempt ${attempt}): "${target.label}" @ (${Math.round(target.x)}, ${Math.round(target.y)})`,
      );
      await this.clickFlipkartBuyNowPointer(target);
      const result = await this.waitForPurchaseNavigation();
      if (result) return result;

      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await page.waitForTimeout(400);
    }

    return null;
  }

  /**
   * Product page: scroll to Buy Now / Buy at / Add to cart and click fast.
   * Skips similar-products / combo sections.
   */
  private async clickAddToCartOrBuyNow(): Promise<'cart' | 'checkout'> {
    const page = this.page!;
    console.log('[checkout-bot] Product URL — fast Buy Now / Add to cart click…');

    const splitResult = await this.clickFlipkartSplitBuyNowButton();
    if (splitResult) return splitResult;

    // Direct step: "Buy now at ₹…" / "Buy at ₹…" text is unique to the main CTA
    // (including the sticky bottom bar). Scroll it in and click before heavy JS scan.
    const directTargets = [
      page.getByRole('button', { name: /buy now at ₹/i }).first(),
      page.getByRole('button', { name: /buy at ₹/i }).first(),
      page.locator("xpath=//*[self::button or @role='button' or self::a][contains(normalize-space(.),'Buy now at ₹')]").first(),
      page.locator("xpath=//*[self::button or @role='button' or self::a][contains(normalize-space(.),'Buy at ₹')]").first(),
      page.getByText(/^buy now at ₹/i).first(),
    ];
    for (const target of directTargets) {
      try {
        if (!(await target.isVisible({ timeout: 1000 }).catch(() => false))) continue;
        const label = (await target.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        if (/similar products|combo|bundle/i.test(label)) continue;
        await target.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(200);
        console.log(`[checkout-bot] Direct Buy Now click: "${label.slice(0, 40)}"`);
        await target.click({ timeout: 5000, force: true });
        let nav = await this.waitForPurchaseNavigation();
        if (nav) return nav;
        const box = await target.boundingBox().catch(() => null);
        if (box) {
          await this.clickFlipkartBuyNowPointer({
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
            label,
          });
          nav = await this.waitForPurchaseNavigation();
          if (nav) return nav;
        }
      } catch {
        /* fall through to JS scan */
      }
    }

    const jsResult = await page.evaluate(async () => {
      const excluded = [
        'similar', 'combo', 'carousel', 'recommendation', 'bundle', 'frequently', 'sponsored',
        'helpcentre', 'help-center', 'breadcrumb',
      ];

      const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
      const aggregateText = (root: Element): string => {
        const parts = [...root.querySelectorAll('div[dir="auto"]')]
          .map((d) => norm(d.textContent ?? ''))
          .filter(Boolean);
        if (parts.length >= 2) return norm(parts.join(''));
        return norm((root as HTMLElement).innerText ?? root.textContent ?? '');
      };

      const isExcluded = (el: Element): boolean => {
        if (el.closest('header, nav')) return true;
        const href = (el as HTMLAnchorElement).href ?? el.querySelector('a')?.getAttribute('href') ?? '';
        if (/helpcentre|\/help\//i.test(href)) return true;

        let cur: Element | null = el;
        while (cur) {
          const cls = (cur.className ?? '').toString().toLowerCase();
          const id = (cur.id ?? '').toLowerCase();
          if (/pdp|product-detail|buy-box|main-cont/i.test(cls + id)) return false;
          if (excluded.some((k) => cls.includes(k) || id.includes(k))) return true;
          const heading = cur.querySelector('h2, h3, [class*="title"]');
          if (heading && /similar products|save more with combo|frequently bought/i.test(heading.textContent ?? '')) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const isPurchaseBtn = (text: string) => {
        const t = norm(text);
        if (/buy with emi/i.test(t) && !/buy now at/i.test(t)) return false;
        return /buy now at|buy at ₹|buy at|buy now|^add to cart$/i.test(t);
      };
      const scoreBtn = (b: HTMLElement, t: string) => {
        let score = 0;
        if (/buy now at/i.test(t)) score = 110;
        else if (/buy at ₹/i.test(t)) score = 105;
        else if (/buy at/i.test(t)) score = 100;
        else if (/buy now/i.test(t)) score = 90;
        else if (/^add to cart$/i.test(t)) score = 80;
        const rect = b.getBoundingClientRect();
        if (rect.bottom >= window.innerHeight - 6 && rect.top > window.innerHeight * 0.4) score += 80;
        if (rect.width > 60 && rect.height > 24) score += 10;
        return score;
      };

      const visible = (b: HTMLElement) => {
        const r = b.getBoundingClientRect();
        return r.width > 8 && r.height > 8 && b.offsetParent !== null && r.bottom > 0 && r.top < window.innerHeight;
      };

      const findBest = () => {
        const candidates = [...document.querySelectorAll('button, [role="button"], a, div')].filter((el) => {
          const t = aggregateText(el);
          return t.length >= 4 && t.length <= 90 && isPurchaseBtn(t);
        }) as HTMLElement[];

        return candidates
          .filter((b) => !isExcluded(b) && visible(b))
          .sort((a, b) => scoreBtn(b, aggregateText(b)) - scoreBtn(a, aggregateText(a)))[0] ?? null;
      };

      let btn: HTMLElement | null = null;
      const scrollStops = [
        window.scrollY,
        0,
        window.innerHeight * 0.35,
        window.innerHeight * 0.7,
        window.innerHeight * 1.05,
        window.innerHeight * 1.4,
      ];
      for (const top of scrollStops) {
        window.scrollTo({ top, behavior: 'instant' });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        btn = findBest();
        if (btn) break;
      }
      if (!btn) return null;

      const clickTarget =
        btn.closest('button, [role="button"], a, [tabindex]') instanceof HTMLElement
          ? (btn.closest('button, [role="button"], a, [tabindex]') as HTMLElement)
          : btn;
      clickTarget.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const r = clickTarget.getBoundingClientRect();
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        label: aggregateText(clickTarget).slice(0, 50),
      };
    }).catch(() => null);

    await page.waitForTimeout(400);

    if (jsResult && typeof jsResult === 'object' && 'x' in jsResult) {
      console.log(`[checkout-bot] Purchase pointer click: "${jsResult.label}"`);
      await this.clickFlipkartBuyNowPointer(jsResult);
      const nav = await this.waitForPurchaseNavigation();
      if (nav) return nav;
    }

    const fallbackSelectors = [
      'button:has-text(/buy now at/i)',
      'button:has-text(/buy at ₹/i)',
      'button:has-text(/buy at/i)',
      ...BUY_NOW_SELECTORS,
      ...ADD_TO_CART_SELECTORS,
    ];
    for (const selector of fallbackSelectors) {
      try {
        const btn = page.locator(selector).first();
        if (!(await btn.isVisible({ timeout: 800 }))) continue;
        const text = (await btn.innerText().catch(() => '')).trim();
        if (/similar products|combo|bundle|buy with emi/i.test(text) && !/buy now at|buy at/i.test(text)) continue;
        await btn.scrollIntoViewIfNeeded({ timeout: 2000 });
        console.log(`[checkout-bot] Fallback purchase click: "${text.slice(0, 40)}"`);
        await btn.click({ timeout: 4000, force: true });
        await page.waitForTimeout(800);
        await this.dismissAddToCartModal();
        if (/checkout|buyflow|address|payment/i.test(page.url())) return 'checkout';
        if (/viewcart/i.test(page.url())) return 'cart';
        const added = await page
          .locator("text=/added to cart|hooray|1 item/i")
          .first()
          .isVisible({ timeout: 1000 })
          .catch(() => false);
        if (added) return 'cart';
      } catch {
        /* next */
      }
    }

    console.warn('[checkout-bot] Purchase button not found — trying view cart');
    if (/\/p\//.test(page.url()) && !page.url().includes('viewcart')) {
      throw new Error('Buy Now / Add to cart click failed — still on product page after all attempts');
    }
    await page.goto('https://www.flipkart.com/viewcart', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(600);
    const cartBody = await page.locator('body').innerText().catch(() => '');
    if (/empty cart|no items/i.test(cartBody)) {
      throw new Error('Cart is empty — purchase button was not clicked on product page');
    }
    return 'cart';
  }

  private async scrapePriceFromPage(): Promise<number> {
    const page = this.page!;
    await this.waitForPriceSignal();
    const body = await page.locator('body').innerText();
    const prices = [...body.matchAll(/₹\s*([\d,]+(?:\.\d+)?)/g)]
      .map((m) => parseFloat(m[1].replace(/,/g, '')))
      .filter((n) => n > 99 && n < 10_000_000);
    if (prices.length > 0) {
      const max = Math.max(...prices);
      return max;
    }
    return this.scrapeCartTotal();
  }

  /** Wait until page shows price/total signals — cart/checkout totals load via AJAX. */
  private async waitForPriceSignal(timeoutMs = 8000): Promise<void> {
    const page = this.page!;
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    await Promise.race([
      page
        .locator("text=/Total Amount|Amount Payable|Price Details|Order Summary/i")
        .first()
        .waitFor({ state: 'visible', timeout: timeoutMs }),
      page.waitForTimeout(timeoutMs),
    ]).catch(() => {});
  }

  // ─── Cart Injection & Constraints ─────────────────────────────────────────

  /** Keywords from product URL slug for matching the target cart line. */
  private productMatchTokens(productUrl: string): string[] {
    try {
      const path = new URL(productUrl).pathname;
      const beforeP = path.split('/p/')[0] ?? path;
      const slug = beforeP.split('/').filter(Boolean).pop() ?? '';
      return slug
        .toLowerCase()
        .split(/[-_]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3 && !/^(itm|www|com|in|gb|ram)$/i.test(t));
    } catch {
      return [];
    }
  }

  /**
   * Product page: click Add to Cart (text) or the sticky cart icon
   * (square cart button left of "Buy with EMI" / "Buy now").
   */
  private async clickAddToCartOnProductPage(): Promise<boolean> {
    const page = this.page!;
    console.log('[checkout-bot] Product page — clicking Add to Cart / cart icon…');

    // 1) Explicit ADD TO CART text buttons
    for (const selector of ADD_TO_CART_SELECTORS) {
      try {
        const btn = page.locator(selector).first();
        if (!(await btn.isVisible({ timeout: 700 }).catch(() => false))) continue;
        const text = (await btn.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        if (/similar|combo|bundle|buy with emi|buy now/i.test(text)) continue;
        await btn.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
        await btn.click({ timeout: 4000, force: true });
        console.log(`[checkout-bot] Add to Cart text click: "${text.slice(0, 40)}"`);
        await page.waitForTimeout(500);
        return true;
      } catch {
        /* next */
      }
    }

    // 2) Sticky bottom cart icon (left of Buy with EMI / Buy now) — screenshot 3
    const iconHit = await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const vh = window.innerHeight;
        const candidates = [...document.querySelectorAll('button, [role="button"], a, div')].filter((el) => {
          const r = (el as HTMLElement).getBoundingClientRect();
          if (r.width < 28 || r.height < 28 || r.width > 120 || r.height > 90) return false;
          if (r.bottom < vh * 0.55 || r.top > vh) return false;
          const t = norm((el as HTMLElement).innerText ?? '');
          if (/buy now|buy with emi|buy at|exchange|apply/i.test(t)) return false;
          // Prefer near a Buy now / EMI sibling in the same sticky bar
          const parent = el.parentElement;
          if (!parent) return false;
          const parentText = norm(parent.innerText ?? '');
          return /buy now|buy with emi|buy at/i.test(parentText);
        }) as HTMLElement[];

        // Prefer leftmost square-ish control in sticky purchase bar
        candidates.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        const el = candidates[0];
        if (!el) return null;
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })
      .catch(() => null);

    if (iconHit && typeof iconHit === 'object' && 'x' in iconHit) {
      console.log(`[checkout-bot] Sticky cart icon click @ (${Math.round(iconHit.x)}, ${Math.round(iconHit.y)})`);
      await page.mouse.click(iconHit.x, iconHit.y);
      await page.waitForTimeout(500);
      return true;
    }

    // 3) Aria / title cart
    for (const sel of [
      '[aria-label*="Add to cart" i]',
      '[aria-label*="add to cart" i]',
      '[title*="Add to cart" i]',
      'button[aria-label*="cart" i]',
    ]) {
      try {
        const btn = page.locator(sel).first();
        if (!(await btn.isVisible({ timeout: 600 }).catch(() => false))) continue;
        await btn.click({ timeout: 3000, force: true });
        console.log(`[checkout-bot] Cart via ${sel}`);
        await page.waitForTimeout(400);
        return true;
      } catch {
        /* next */
      }
    }

    return false;
  }

  /**
   * After Add to Cart: click GO TO CART if shown, else header cart icon, else /viewcart.
   */
  private async ensureOnCartPage(): Promise<void> {
    const page = this.page!;
    if (/viewcart/i.test(page.url())) {
      await this.dismissCartBlockers();
      return;
    }

    // Toast / modal "GO TO CART"
    const goSelectors = [
      'text=GO TO CART',
      'text=Go to Cart',
      'text=Go To Cart',
      'text=VIEW CART',
      'text=View Cart',
      "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'GO TO CART')]",
      "xpath=//a[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'GO TO CART')]",
    ];
    for (const sel of goSelectors) {
      if (await page.locator(sel).first().click({ timeout: 1200 }).then(() => true).catch(() => false)) {
        console.log('[checkout-bot] Clicked GO TO CART');
        await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(400);
        if (/viewcart/i.test(page.url())) {
          await this.dismissCartBlockers();
          return;
        }
      }
    }

    await this.dismissAddToCartModal();

    // Header cart icon (click again as user described)
    const headerCart = page.locator('a[href*="viewcart"]').first();
    if (await headerCart.isVisible({ timeout: 1500 }).catch(() => false)) {
      console.log('[checkout-bot] Clicking header Cart icon');
      await headerCart.click({ timeout: 4000 }).catch(() => {});
      await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(400);
    }

    if (!/viewcart/i.test(page.url())) {
      console.log('[checkout-bot] Navigating directly to /viewcart');
      await page.goto('https://www.flipkart.com/viewcart', { waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    await this.dismissCartBlockers();
    await this.dismissPopups();
  }

  /**
   * Keep only the target product in cart — click Remove on every other line
   * (Save for later | Remove | Buy this now row).
   */
  private async removeOtherCartItems(productUrl: string): Promise<void> {
    const page = this.page!;
    const tokens = this.productMatchTokens(productUrl);
    console.log(`[checkout-bot] Cart cleanup — keep product matching: [${tokens.slice(0, 6).join(', ')}…]`);

    for (let pass = 0; pass < 12; pass++) {
      const removed = await page.evaluate((matchTokens: string[]) => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const matches = (text: string) => {
          const t = text.toLowerCase();
          if (!matchTokens.length) return true;
          const hits = matchTokens.filter((tok) => t.includes(tok)).length;
          return hits >= Math.min(3, Math.max(2, Math.ceil(matchTokens.length * 0.45)));
        };

        // Find Remove controls; walk up to a card-sized container
        const removeEls = [...document.querySelectorAll('button, [role="button"], div, span, a')].filter((el) => {
          const t = norm(el.textContent ?? '');
          return /^remove$/i.test(t) || /^remove$/i.test(norm(t.replace(/[^\w\s]/g, '')));
        }) as HTMLElement[];

        for (const rem of removeEls) {
          let card: HTMLElement | null = rem;
          for (let i = 0; i < 8 && card; i++) {
            const t = norm(card.innerText ?? '');
            if (t.length > 40 && t.length < 2500 && /₹/.test(t)) break;
            card = card.parentElement;
          }
          if (!card) continue;
          const cardText = norm(card.innerText ?? '');
          if (matches(cardText)) continue; // keep target
          rem.click();
          return true;
        }
        return false;
      }, tokens);

      if (!removed) break;

      await page.waitForTimeout(350);
      // Confirm REMOVE in dialog if shown
      const confirm =
        (await page.getByRole('button', { name: /^remove$/i }).last().click({ timeout: 1500 }).then(() => true).catch(() => false)) ||
        (await page.locator('text=/^REMOVE$/i').last().click({ timeout: 1200 }).then(() => true).catch(() => false)) ||
        (await page.getByText(/^Remove$/i).last().click({ timeout: 1000 }).then(() => true).catch(() => false));
      if (confirm) {
        console.log('[checkout-bot] Confirmed Remove on non-target cart item');
        await page.waitForTimeout(500);
      }
    }

    const body = await page.locator('body').innerText().catch(() => '');
    if (/your cart is empty|empty cart/i.test(body)) {
      throw new Error('Cart became empty after cleanup — target product was removed or never added');
    }
  }

  /**
   * Cart Qty flow (screenshots 5–7):
   *   Qty: N → more → Enter Quantity → type qty → APPLY
   * Skip entirely when quantity is 1.
   */
  private async setCartItemQuantity(quantity: number): Promise<void> {
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    if (qty <= 1) {
      console.log('[checkout-bot] Quantity is 1 — skipping Qty / more / Enter Quantity');
      return;
    }

    const page = this.page!;
    if (!/viewcart/i.test(page.url())) {
      await page.goto('https://www.flipkart.com/viewcart', { waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    await this.dismissCartBlockers();
    await this.dismissPopups();
    // Cart line items hydrate async — wait for Qty control
    await page
      .locator('text=/Qty\\s*:\\s*\\d+/i')
      .first()
      .waitFor({ state: 'visible', timeout: 12000 })
      .catch(() => {});
    await page.waitForTimeout(400);

    console.log(`[checkout-bot] Setting cart quantity to ${qty} via Qty → more → Enter Quantity`);

    const clickQtyDropdown = async (): Promise<boolean> => {
      // Prefer DOM scan — Flipkart Qty control is often a div, not a real <button>
      const hit = await page
        .evaluate(() => {
          const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
          const nodes = [...document.querySelectorAll('div, span, button, [role="button"], select')];
          const candidates = nodes.filter((el) => {
            const t = norm(el.textContent ?? '');
            if (!/^qty\s*:\s*\d+$/i.test(t) && !/^qty\s*:\s*\d+/i.test(t)) return false;
            // Prefer the compact control, not a huge card that merely contains "Qty: 1"
            if (t.length > 24) return false;
            const r = (el as HTMLElement).getBoundingClientRect();
            return r.width > 20 && r.height > 12 && r.bottom > 0 && r.top < window.innerHeight;
          }) as HTMLElement[];
          // Smallest matching node (actual dropdown chip)
          candidates.sort((a, b) => {
            const ta = norm(a.textContent ?? '').length;
            const tb = norm(b.textContent ?? '').length;
            if (ta !== tb) return ta - tb;
            return a.getBoundingClientRect().width - b.getBoundingClientRect().width;
          });
          const el = candidates[0];
          if (!el) return null;
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: norm(el.textContent ?? '') };
        })
        .catch(() => null);

      if (hit && typeof hit === 'object' && 'x' in hit) {
        console.log(`[checkout-bot] Qty dropdown click: "${hit.label}" @ (${Math.round(hit.x)}, ${Math.round(hit.y)})`);
        await page.mouse.click(hit.x, hit.y);
        await page.waitForTimeout(450);
        return true;
      }

      const locators = [
        page.locator('text=/Qty\\s*:\\s*\\d+/i').first(),
        page.getByText(/Qty\s*:\s*\d+/i).first(),
        page.locator("xpath=//*[contains(translate(normalize-space(.),'QTY','qty'),'qty:') and string-length(normalize-space(.))<20]").first(),
      ];
      for (const loc of locators) {
        try {
          if (!(await loc.isVisible({ timeout: 1500 }).catch(() => false))) continue;
          await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
          await loc.click({ timeout: 4000, force: true });
          await page.waitForTimeout(450);
          return true;
        } catch {
          /* next */
        }
      }
      return false;
    };

    const openMoreAndFill = async (): Promise<boolean> => {
      // If desired qty is in the quick list (1–3 / 1–9), click it directly
      if (qty <= 9) {
        const direct = page
          .locator(`[role="listbox"] >> text=/^${qty}$/`)
          .or(page.locator(`[role="menu"] >> text=/^${qty}$/`))
          .or(page.getByRole('option', { name: String(qty) }))
          .or(page.locator(`xpath=//div[normalize-space()='${qty}' or normalize-space()='${qty}.']`))
          .first();
        if (await direct.isVisible({ timeout: 700 }).catch(() => false)) {
          await direct.click({ timeout: 2000 });
          await page.waitForTimeout(400);
          console.log(`[checkout-bot] Selected Qty ${qty} from dropdown list`);
          return true;
        }
      }

      // Click "more" (screenshot 6)
      const moreClicked =
        (await page
          .evaluate(() => {
            const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
            const el = [...document.querySelectorAll('div, span, button, li, [role="option"], a')].find((n) => {
              const t = norm(n.textContent ?? '');
              return /^more$/i.test(t);
            }) as HTMLElement | undefined;
            if (!el) return false;
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
            el.click();
            return true;
          })
          .catch(() => false)) ||
        (await page.getByText(/^more$/i).first().click({ timeout: 2500 }).then(() => true).catch(() => false)) ||
        (await page.locator('text=/^more$/i').first().click({ timeout: 2000 }).then(() => true).catch(() => false));

      if (!moreClicked) {
        console.warn('[checkout-bot] Qty "more" not found');
        return false;
      }
      console.log('[checkout-bot] Clicked Qty → more');
      await page.waitForTimeout(500);

      // Enter Quantity modal (screenshot 7)
      const qtyInput = page
        .getByPlaceholder(/^Quantity$/i)
        .or(page.getByPlaceholder(/Quantity/i))
        .or(page.locator('input[placeholder*="Quantity" i]'))
        .or(page.locator("xpath=//*[contains(.,'Enter Quantity')]//input"))
        .or(page.locator('[role="dialog"] input'))
        .or(page.locator('input[type="number"], input[type="tel"], input[type="text"]'))
        .first();

      try {
        await qtyInput.waitFor({ state: 'visible', timeout: 6000 });
      } catch {
        console.warn('[checkout-bot] Enter Quantity input not visible');
        return false;
      }

      await qtyInput.click({ timeout: 2000 });
      await qtyInput.fill('');
      await qtyInput.press('Control+A').catch(() => {});
      await qtyInput.fill(String(qty));
      // Some Flipkart builds need type() for React controlled inputs
      await qtyInput.evaluate((el, value) => {
        const input = el as HTMLInputElement;
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, String(qty));
      await page.waitForTimeout(200);
      console.log(`[checkout-bot] Typed quantity ${qty} in Enter Quantity modal`);

      const applyClicked =
        (await page
          .evaluate(() => {
            const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
            const btn = [...document.querySelectorAll('button, [role="button"], div, span')].find((n) => {
              const t = norm(n.textContent ?? '');
              return /^apply$/i.test(t);
            }) as HTMLElement | undefined;
            if (!btn) return false;
            btn.click();
            return true;
          })
          .catch(() => false)) ||
        (await page.getByRole('button', { name: /^apply$/i }).first().click({ timeout: 3000 }).then(() => true).catch(() => false)) ||
        (await page.locator('text=/^APPLY$/i').first().click({ timeout: 2000 }).then(() => true).catch(() => false));

      if (!applyClicked) {
        console.warn('[checkout-bot] APPLY not found on Enter Quantity modal');
        return false;
      }
      await page.waitForTimeout(700);
      return true;
    };

    const qtyLooksUpdated = async (): Promise<boolean> => {
      const body = await page.locator('body').innerText().catch(() => '');
      return new RegExp(`Qty\\s*:\\s*${qty}\\b`, 'i').test(body);
    };

    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      console.log(`[checkout-bot] Qty set attempt ${attempt}/3`);
      const opened = await clickQtyDropdown();
      if (!opened) {
        console.warn(`[checkout-bot] Qty dropdown not found (attempt ${attempt})`);
        await page.waitForTimeout(600);
        continue;
      }
      ok = await openMoreAndFill();
      if (ok && (await qtyLooksUpdated())) {
        console.log(`[checkout-bot] Cart quantity confirmed as Qty: ${qty}`);
        return;
      }
      if (ok) {
        // APPLY may have worked even if label refresh is slow
        await page.waitForTimeout(800);
        if (await qtyLooksUpdated()) {
          console.log(`[checkout-bot] Cart quantity confirmed as Qty: ${qty}`);
          return;
        }
        console.warn('[checkout-bot] APPLY clicked but Qty label not updated yet — retrying');
        ok = false;
      }
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);
    }

    if (await qtyLooksUpdated()) {
      console.log(`[checkout-bot] Cart quantity set to ${qty}`);
      return;
    }

    throw new Error(
      `Could not set cart quantity to ${qty} — Qty → more → Enter Quantity → APPLY failed after retries`,
    );
  }

  async addToCartAndValidate(ctx: OrderRunContext): Promise<{ cartTotal: number; deliveryDate: Date | null }> {
    const { run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.InCart, { step: 'product_page', url: run.productUrl });

    await this.ensureFullscreenWindow();
    this.setRecoveryUrl(run.productUrl);
    await page.goto(run.productUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForLoadState('domcontentloaded', { timeout: 8000 }).catch(() => {});
    await this.dismissPopups(true);
    await this.dismissBrowserPermissionPrompts();
    await this.waitForProductPageReady();
    await this.ensureFullscreenWindow();

    if (isDemoAtProductPage()) {
      await this.callbacks.onStatusChange(OrderRunStatus.ManualIntervention, {
        step: 'demo_recording_at_product',
        message:
          'PLAYWRIGHT DEMO: Bot stopped at product page. Purple banner in Chrome. Manually show steps — close browser when done.',
        logFile: getDemoLogFile(),
      });
      await this.callbacks.onNotification(
        'demo',
        'Playwright demo started',
        'Purple banner dikhega Chrome ke top par. Bot ruk gaya — manually steps dikhao. Browser band = recording done.',
      );
      await runProductPageDemoRecording(page, { runId: run.id, productUrl: run.productUrl });
    }

    await this.assertProductBuyable();

    // 1) Add to Cart (icon or button) — do NOT Buy Now for this flow
    let added = await this.clickAddToCartOnProductPage();
    if (!added) {
      console.warn('[checkout-bot] Add to Cart icon/text missed — falling back to purchase CTA scan');
      await this.clickAddToCartOrBuyNow().catch(() => null);
    }

    // 2) GO TO CART / header cart /viewcart
    await this.ensureOnCartPage();

    const cartBodyEarly = await page.locator('body').innerText().catch(() => '');
    if (/empty cart|your cart is empty/i.test(cartBodyEarly)) {
      // Retry once: back to PDP → Add to Cart → cart
      console.warn('[checkout-bot] Cart empty — retrying Add to Cart from product page');
      await page.goto(run.productUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await this.waitForProductPageReady();
      added = await this.clickAddToCartOnProductPage();
      if (!added) await this.clickAddToCartOrBuyNow().catch(() => null);
      await this.ensureOnCartPage();
    }

    const cartBody = await page.locator('body').innerText().catch(() => '');
    if (/empty cart|your cart is empty/i.test(cartBody)) {
      throw new Error(
        'Cart is empty after Add to Cart — ensure product URL is buyable and cart icon / ADD TO CART is visible',
      );
    }

    // 3) Remove other items — keep only this product
    await this.removeOtherCartItems(run.productUrl);

    // 4) Qty → more → Enter Quantity (skip when qty === 1)
    const desiredQty = Math.max(1, Math.floor(Number(run.quantity) || 1));
    console.log(`[checkout-bot] Cart ready — desired quantity from order run = ${desiredQty}`);
    await this.callbacks.onStatusChange(OrderRunStatus.InCart, {
      step: 'set_cart_quantity',
      quantity: desiredQty,
    });
    await this.setCartItemQuantity(desiredQty);

    await this.dismissCartBlockers();
    const cartTotal = await this.scrapeCartTotal();
    const deliveryDate = await this.scrapeEstimatedDelivery();

    await prisma.orderRun.update({
      where: { id: run.id },
      data: {
        cartTotal,
        estimatedDelivery: deliveryDate,
      },
    });

    if (cartTotal > Number(run.totalPrice)) {
      await this.callbacks.onStatusChange(OrderRunStatus.ConstraintFailed, {
        reason: 'PRICE_EXCEEDED',
        cartTotal,
        maxPrice: Number(run.totalPrice),
      });
      throw new Error(`Cart total ₹${cartTotal} exceeds max ₹${run.totalPrice}`);
    }

    if (run.latestDeliveryDate && deliveryDate && deliveryDate > run.latestDeliveryDate) {
      await this.callbacks.onStatusChange(OrderRunStatus.ConstraintFailed, {
        reason: 'DELIVERY_TOO_LATE',
        deliveryDate: deliveryDate.toISOString(),
        latestAllowed: run.latestDeliveryDate.toISOString(),
      });
      throw new Error(`Delivery ${deliveryDate.toDateString()} exceeds deadline`);
    }

    return { cartTotal, deliveryDate };
  }

  private async scrapeCartTotal(): Promise<number> {
    const page = this.page!;
    await this.waitForPriceSignal();

    const selectors = [
      "xpath=//span[contains(text(),'Total Amount')]/following::span[contains(text(),'₹')][1]",
      "xpath=//div[contains(text(),'Amount Payable')]/following::*[contains(text(),'₹')][1]",
      "xpath=//*[contains(text(),'Order Total')]/following::*[contains(text(),'₹')][1]",
      "xpath=//div[contains(@class,'_2-ixZu') or contains(text(),'Total')]/following-sibling::*",
    ];

    const attempts = 4;
    for (let attempt = 0; attempt < attempts; attempt++) {
      for (const sel of selectors) {
        try {
          const text = await page.locator(sel).first().innerText({ timeout: 2500 });
          const match = text.replace(/,/g, '').match(/₹?\s*([\d.]+)/);
          if (match) return parseFloat(match[1]);
        } catch {
          // continue
        }
      }

      const body = await page.locator('body').innerText().catch(() => '');
      const prices = [...body.matchAll(/₹\s*([\d,]+(?:\.\d+)?)/g)]
        .map((m) => parseFloat(m[1].replace(/,/g, '')))
        .filter((n) => n > 99 && n < 10_000_000);
      if (prices.length > 0) return Math.max(...prices);

      if (attempt < attempts - 1) {
        console.warn(
          `[checkout-bot] Cart total not found (attempt ${attempt + 1}/${attempts}) — url=${page.url()}, retrying…`,
        );
        await this.dismissCartBlockers();
        await this.dismissPopups();
        await this.confirmFlipkartAddressSuggestion();
        if (attempt === attempts - 2 && !/viewcart|checkout/i.test(page.url())) {
          await page
            .goto('https://www.flipkart.com/viewcart', { waitUntil: 'domcontentloaded', timeout: 30000 })
            .catch(() => {});
        }
        await page.waitForTimeout(1800);
      }
    }

    const finalBody = (await page.locator('body').innerText().catch(() => '')).slice(0, 200).replace(/\s+/g, ' ');
    throw new Error(
      `Unable to scrape cart total — url=${page.url()} bodyStart="${finalBody}"`,
    );
  }

  private async scrapeEstimatedDelivery(): Promise<Date | null> {
    const page = this.page!;
    try {
      const text = await page
        .locator("xpath=//*[contains(text(),'Delivery') or contains(text(),'delivery')]")
        .first()
        .innerText({ timeout: 5000 });
      const dateMatch = text.match(/(\d{1,2})\s+(\w{3,9})(?:\s+(\d{4}))?/i);
      if (dateMatch) {
        const [, day, month, year] = dateMatch;
        const parsed = new Date(`${day} ${month} ${year ?? new Date().getFullYear()}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }
    } catch {
      // delivery date optional
    }
    return null;
  }

  /** Legacy PDP quantity stepper — cart Qty→more→APPLY is preferred (see setCartItemQuantity). */
  private async setProductQuantity(quantity: number): Promise<void> {
    if (quantity <= 1) return;
    // Prefer cart flow when already on viewcart
    if (/viewcart/i.test(this.page?.url() ?? '')) {
      await this.setCartItemQuantity(quantity);
      return;
    }
    const page = this.page!;

    const qtySelectors = [
      'select[class*="quantity" i]',
      'select[id*="quantity" i]',
      "xpath=//select[contains(@class,'quantity') or ancestor::*[contains(.,'Quantity')]]",
    ];

    for (const sel of qtySelectors) {
      try {
        await page.locator(sel).first().selectOption(String(quantity), { timeout: 2000 });
        return;
      } catch {
        /* try next */
      }
    }

    const plusBtn = page
      .locator("xpath=//*[contains(.,'Quantity')]/ancestor::div[1]//button[contains(.,'+') or @aria-label='+']")
      .first();
    for (let i = 1; i < quantity; i++) {
      await plusBtn.click({ timeout: 2000 }).catch(() => {});
      await this.randomDelay(80, 150);
    }
  }

  // ─── Shipping Address ─────────────────────────────────────────────────────

  async ensureShippingAddress(ctx: OrderRunContext): Promise<void> {
    const { run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.InCart, { step: 'shipping_address' });

    if (this.isBlockedFlipkartPage(page.url())) {
      await page.goto('https://www.flipkart.com/viewcart', { waitUntil: 'domcontentloaded', timeout: 60000 });
    }

    this.setRecoveryUrl(page.url().includes('checkout') ? page.url() : 'https://www.flipkart.com/viewcart');

    if (!page.url().includes('viewcart') && !/checkout|buyflow|address|payment/i.test(page.url())) {
      await page.goto('https://www.flipkart.com/viewcart', { waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    await this.dismissCartBlockers();
    await this.dismissPopups();

    const alreadyOnCheckout = /checkout|buyflow|address|payment|confirm/i.test(page.url());

    if (!alreadyOnCheckout) {
      const placed = await this.clickPlaceOrderOnCart();
      if (!placed) {
        console.warn('[checkout-bot] Place Order not found — may already be on checkout');
      }
      await page.waitForURL(/checkout|confirm|address|payment|buyflow/i, { timeout: 25000 }).catch(() => {});
    } else {
      console.log('[checkout-bot] Already on checkout — filling address');
    }
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await this.randomDelay(350, 550);

    const onForm = await this.isOnAddressForm();
    const bodyText = await page.locator('body').innerText();
    const hasSavedMatch =
      !onForm &&
      bodyText.includes(run.pinCode) &&
      (bodyText.toLowerCase().includes(run.addressFullName.trim().toLowerCase().slice(0, 8)) ||
        bodyText.includes(run.locality.slice(0, 8)) ||
        bodyText.includes(run.fullAddress.slice(0, 12)) ||
        bodyText.includes(run.addressMobile.replace(/\D/g, '').slice(-10)));

    let addressHandled = false;
    if (hasSavedMatch) {
      console.log('[checkout-bot] Existing saved address found — selecting');
      addressHandled = await this.selectSavedAddress(run);
      if (!addressHandled) {
        console.warn('[checkout-bot] Saved address click failed — will fill new address');
      }
    }

    if (!addressHandled) {
      if (!onForm) {
        const addAddressSelectors = [
          'text=Add a new address',
          'text=ADD NEW ADDRESS',
          'text=Add New Address',
          'text=+ Add New',
          'text=Deliver to a new address',
          'text=Change',
        ];
        for (const sel of addAddressSelectors) {
          if (await page.locator(sel).first().click({ timeout: 2500 }).then(() => true).catch(() => false)) {
            await page.waitForTimeout(800);
            break;
          }
        }
      }

      await page
        .locator("text=/Add delivery address|Full Name|Save Address/i")
        .first()
        .waitFor({ state: 'visible', timeout: 15000 })
        .catch(() => {});

      await this.dismissFlipkartLocationPrompts();
      await this.fillFlipkartAddressForm(run);
      await this.saveFlipkartAddress();
      await this.randomDelay(600, 1000);
    }

    for (let i = 0; i < 4; i++) {
      await this.advanceCheckoutStep(`post-address-${i}`);
    }
    console.log('[checkout-bot] Shipping address step complete');
  }

  // ─── GST Invoice ──────────────────────────────────────────────────────────

  async ensureGstDetails(ctx: OrderRunContext): Promise<void> {
    const { run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.InCart, { step: 'gst_details' });

    const gstToggles = [
      'text=Use GSTIN for Business Purchase',
      'text=Have a GST number',
      'text=Business / GST',
      'text=Business/GST',
      'text=Use GST Invoice',
      'text=I have a GST number',
      'text=Add GST details',
      'text=GST Invoice',
      'text=Claim input tax credit',
      'text=Business Purchase',
    ];
    let expanded = false;
    for (const sel of gstToggles) {
      if (await page.locator(sel).first().click({ timeout: 1200 }).then(() => true).catch(() => false)) {
        expanded = true;
        console.log(`[checkout-bot] GST section expanded via ${sel}`);
        break;
      }
    }
    if (!expanded) {
      await page
        .evaluate(() => {
          const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
          const hit = [...document.querySelectorAll('button, label, div, span, a, [role="button"]')].find((el) =>
            /gst|gstin|business purchase|input tax credit/i.test(norm(el.textContent ?? '')),
          ) as HTMLElement | undefined;
          hit?.scrollIntoView({ block: 'center', behavior: 'instant' });
          hit?.click();
        })
        .catch(() => {});
    }
    await this.randomDelay(200, 300);

    if (!run.gstNumber?.trim()) {
      console.log('[checkout-bot] No GSTIN in order — GST section opened, skipping fill');
      await this.advanceCheckoutStep('post-gst-skip');
      return;
    }

    console.log('[checkout-bot] Filling GST details…');
    const gstin = run.gstNumber.trim().toUpperCase();
    await this.fastFill(
      [
        "input[name*='gst' i]",
        "input[placeholder*='GSTIN' i]",
        "input[placeholder*='GST' i]",
        "input[id*='gst' i]",
      ],
      gstin,
    ).catch(() => {});

    const businessName = run.gstBusinessName?.trim() || run.addressFullName;
    if (businessName) {
      await this.fastFill(
        [
          "input[name*='business' i]",
          "input[placeholder*='Business' i]",
          "input[placeholder*='Company' i]",
          "input[placeholder*='Legal' i]",
          "input[placeholder*='Trade' i]",
        ],
        businessName,
      ).catch(() => {});
    }

    const saveSelectors = [
      'text=Save GSTIN',
      'text=Save',
      'text=Continue',
      'text=CONTINUE',
      'text=Confirm',
    ];
    for (const sel of saveSelectors) {
      if (await page.locator(sel).first().click({ timeout: 2500 }).then(() => true).catch(() => false)) break;
    }
    await this.randomDelay(300, 500);
    for (let i = 0; i < 2; i++) await this.advanceCheckoutStep('post-gst');
    console.log('[checkout-bot] GST details applied');
  }

  // ─── Offers ───────────────────────────────────────────────────────────────

  /** Open coupon UI and apply code at checkout offers step. */
  private async applyCouponAtCheckout(code: string): Promise<boolean> {
    const page = this.page!;
    const input = page.locator(
      "input[placeholder*='coupon' i], input[name*='coupon' i], input[id*='coupon' i]",
    ).first();

    const openSelectors = [
      'text=Apply Coupon',
      'text=Apply coupon',
      'text=Have a coupon',
      'text=Enter Coupon Code',
      'text=Coupons',
      "xpath=//*[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'COUPON') and (self::button or self::a or @role='button')]",
    ];

    if (!(await input.isVisible({ timeout: 1500 }).catch(() => false))) {
      for (const sel of openSelectors) {
        await page.locator(sel).first().click({ timeout: 2500 }).catch(() => {});
        await page.waitForTimeout(450);
        if (await input.isVisible({ timeout: 800 }).catch(() => false)) break;
      }
    }

    if (!(await input.isVisible({ timeout: 2500 }).catch(() => false))) {
      console.warn('[checkout-bot] Coupon input not found on offers page');
      return false;
    }

    await input.scrollIntoViewIfNeeded().catch(() => {});
    await input.click({ timeout: 3000 });
    await input.fill('');
    await input.fill(code);

    const applyBtn = page.locator(
      "xpath=//input[contains(@placeholder,'coupon') or contains(@name,'coupon')]/ancestor::div[1]//button[normalize-space()='Apply'] | //button[normalize-space()='Apply' or normalize-space()='APPLY']",
    ).first();
    if (await applyBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await applyBtn.click({ timeout: 4000 });
    } else {
      await page.keyboard.press('Enter').catch(() => {});
    }
    await page.waitForTimeout(1500);

    const body = await page.locator('body').innerText().catch(() => '');
    if (/invalid coupon|not applicable|could not apply|coupon.*fail/i.test(body)) {
      console.warn('[checkout-bot] Coupon may not have applied:', code);
      return false;
    }
    console.log('[checkout-bot] Coupon applied:', code);
    return true;
  }

  /**
   * Apply SuperCoin only when worthwhile (e.g. 1 SuperCoin saves >= Rs 100).
   * Respects run.superCoinOffer (1-coin deals) and run.superCoin (general toggle).
   */
  private async applySuperCoinIntelligently(run: OrderRun): Promise<void> {
    if (!run.superCoin && !run.superCoinOffer) return;

    const page = this.page!;
    const minDiscount = 100;

    const result = await page.evaluate(
      ({ minDiscount, wantOneCoinOffer, wantGeneral }) => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const parseDiscount = (text: string): number => {
          const m =
            text.match(/(?:save|off|discount|get|extra)\s*₹?\s*([\d,]+)/i) ||
            text.match(/₹\s*([\d,]+)/);
          return m ? parseInt(m[1].replace(/,/g, ''), 10) : 0;
        };

        type Pick = { el: HTMLElement; discount: number; score: number; label: string };
        let best: Pick | null = null;

        const nodes = [...document.querySelectorAll('label, [role="radio"], [role="checkbox"], button, div, span')];
        for (const node of nodes) {
          const t = norm(node.textContent ?? '');
          if (!/super\s*coin/i.test(t) || t.length > 220) continue;

          const discount = parseDiscount(t);
          const isOneCoin = /1\s*super\s*coin/i.test(t);

          if (wantOneCoinOffer && !isOneCoin) continue;
          if (!wantOneCoinOffer && wantGeneral && isOneCoin && discount > 0 && discount < minDiscount) continue;
          if (!wantGeneral && !wantOneCoinOffer) continue;
          if (discount > 0 && discount < minDiscount && !wantGeneral) continue;

          let score = discount;
          if (isOneCoin && wantOneCoinOffer) score += 60;
          if (node.tagName === 'LABEL') score += 15;
          if (score <= 0 && wantGeneral) score = 10;

          if (!best || score > best.score) {
            best = { el: node as HTMLElement, discount, score, label: t.slice(0, 90) };
          }
        }

        if (best && (best.discount >= minDiscount || wantGeneral || (wantOneCoinOffer && best.discount >= minDiscount))) {
          best.el.scrollIntoView({ behavior: 'instant', block: 'center' });
          best.el.click();
          return { clicked: true, discount: best.discount, label: best.label };
        }
        return { clicked: false, discount: 0, label: '' };
      },
      { minDiscount, wantOneCoinOffer: run.superCoinOffer, wantGeneral: run.superCoin },
    );

    if (result.clicked) {
      console.log(
        `[checkout-bot] SuperCoin offer selected (discount ~₹${result.discount}): ${result.label}`,
      );
      await this.randomDelay(400, 700);
      return;
    }

    // Fallback: generic SuperCoin toggles
    const fallback = run.superCoinOffer
      ? ["xpath=//label[contains(.,'1 SuperCoin') or contains(.,'1 coin')]", 'text=1 SuperCoin']
      : ["xpath=//label[contains(.,'SuperCoin')]", 'text=SuperCoins', 'text=Use SuperCoins'];

    for (const sel of fallback) {
      const loc = page.locator(sel).first();
      if (await loc.isVisible({ timeout: 2000 }).catch(() => false)) {
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        await loc.click({ timeout: 3000 });
        console.log('[checkout-bot] SuperCoin fallback toggle clicked');
        await this.randomDelay(300, 500);
        return;
      }
    }

    console.warn('[checkout-bot] No suitable SuperCoin offer found (min discount ₹100)');
  }

  async applyOffers(ctx: OrderRunContext): Promise<void> {
    const { run, coupon } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.ApplyingOffers);

    await page
      .click('text=Continue')
      .catch(() => page.click('text=CONTINUE'))
      .catch(() => page.click('text=Deliver here'))
      .catch(() => {});
    await this.randomDelay(500, 800);

    const couponToApply = run.couponCode?.trim() || coupon?.coupon;
    if (couponToApply) {
      await this.applyCouponAtCheckout(couponToApply).catch((e) => {
        console.warn('[checkout-bot] Coupon step error:', e);
      });
    }

    await this.applySuperCoinIntelligently(run);
    console.log('[checkout-bot] Offers step complete');
    await this.ensureOnPaymentPage();
  }

  // ─── Payment Routing ──────────────────────────────────────────────────────

  async processPayment(ctx: OrderRunContext): Promise<void> {
    const { run } = ctx;
    await this.callbacks.onStatusChange(OrderRunStatus.Payment);

    await this.ensureOnPaymentPage();

    switch (run.paymentOption) {
      case PaymentOption.COD:
        await this.payCod();
        break;
      case PaymentOption.Card:
        if (!run.card) throw new Error('Card payment selected but no card joined');
        await this.payCard(run.card);
        break;
      case PaymentOption.GiftCard:
        if (!run.giftCard) throw new Error('Gift card payment selected but no gift card joined');
        await this.payGiftCard(run.giftCard);
        break;
    }
  }

  private async payCod(): Promise<void> {
    const page = this.page!;
    const codSelectors = [
      "xpath=//div[contains(text(),'Cash on Delivery') or contains(text(),'Pay on delivery')]",
      'text=Cash on Delivery',
      'text=Pay on delivery',
      "xpath=//span[contains(.,'Cash on Delivery')]",
    ];
    for (const sel of codSelectors) {
      try {
        await page.locator(sel).first().click({ timeout: 5000 });
        break;
      } catch {
        // try next
      }
    }
    await this.randomDelay(400, 800);
    await this.clickFirst([
      'text=Continue',
      'text=CONTINUE',
      'text=Accept',
      'text=Proceed',
    ]);
    console.log('[checkout-bot] COD payment selected');
  }

  private async payCard(card: Card): Promise<void> {
    const page = this.page!;
    const decrypted = decryptCard(card);
    const last4 = decrypted.cardNo.replace(/\s/g, '').slice(-4);

    console.log(`[checkout-bot] Card payment — using card ending ${last4}`);

    const cardPaymentSelectors = [
      'text=Credit / Debit / ATM Card',
      'text=Debit / Credit Card',
      "xpath=//div[contains(.,'Credit') and contains(.,'Debit')]",
      "xpath=//span[contains(.,'Credit') or contains(.,'Debit Card')]",
      "xpath=//div[contains(text(),'Credit') or contains(text(),'Debit') or contains(text(),'Card')]",
    ];
    for (const sel of cardPaymentSelectors) {
      const loc = page.locator(sel).first();
      if (await loc.isVisible({ timeout: 4000 }).catch(() => false)) {
        await loc.scrollIntoViewIfNeeded().catch(() => {});
        await loc.click({ timeout: 4000 });
        break;
      }
    }
    await this.randomDelay(300, 500);

    const savedCard = page.locator(`text=${last4}`).first();
    if (await savedCard.isVisible({ timeout: 2500 }).catch(() => false)) {
      await savedCard.scrollIntoViewIfNeeded().catch(() => {});
      await savedCard.click();
      await this.fastFill("input[placeholder*='CVV' i], input[name*='cvv' i]", decrypted.cvv).catch(() => {});
      const payBtn = page.locator('text=Pay').first();
      await payBtn.scrollIntoViewIfNeeded().catch(() => {});
      await payBtn.click({ timeout: 5000 }).catch(() => page.click('text=Continue'));
      console.log('[checkout-bot] Selected saved card on Flipkart');
      return;
    }

    await page.locator("input[name*='card' i], input[placeholder*='card number' i]").first()
      .scrollIntoViewIfNeeded()
      .catch(() => {});
    await this.humanType("input[name*='card' i], input[placeholder*='card number' i]", decrypted.cardNo);
    await this.randomDelay(200, 350);
    await this.humanType("input[name*='valid' i], input[placeholder*='MM' i], input[placeholder*='Valid' i]", decrypted.validThru);
    await this.randomDelay(200, 350);
    await this.humanType("input[name*='cvv' i], input[placeholder*='CVV' i]", decrypted.cvv);

    if (decrypted.cardPassword) {
      await this.humanType("input[name*='password' i], input[placeholder*='password' i]", decrypted.cardPassword);
    }

    await page.click('text=Pay').catch(() => page.click('text=Continue'));
    console.log('[checkout-bot] Card details entered at payment step');
  }

  private async payGiftCard(giftCard: GiftCard): Promise<void> {
    const page = this.page!;
    const decrypted = decryptGiftCard(giftCard);

    await page.click('text=Gift Card').catch(() => page.click("xpath=//div[contains(text(),'Gift Card')]"));
    await this.randomDelay();
    await this.humanType("input[name*='cardNumber' i]", decrypted.giftCardNo);
    await this.humanType("input[name*='pin' i]", decrypted.giftCardPassword);
    await page.click('text=ADD GIFT CARD').catch(() => page.click('text=Apply'));
  }

  // ─── Place Order ──────────────────────────────────────────────────────────

  async placeOrder(ctx: OrderRunContext): Promise<string | null> {
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.PlacingOrder);

    console.log('[checkout-bot] Placing order…');
    await this.clickFirst([
      'text=Accept and place order',
      'text=Accept & place order',
      'text=Place Order',
      'text=PLACE ORDER',
      'text=Pay',
      'text=Confirm Order',
      'text=Confirm',
    ], 8000);

    await page
      .waitForURL(/orderconfirmation|thanks|order-summary|buyflow\/confirmation/i, { timeout: 90000 })
      .catch(() => {});
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);

    const body = await page.locator('body').innerText();
    const patterns = [
      /(OD[A-Z0-9]{10,})/,
      /order\s*(?:id|#)?\s*:?\s*([A-Z0-9]{10,20})/i,
    ];
    for (const pattern of patterns) {
      const orderMatch = body.match(pattern);
      if (orderMatch?.[1]) {
        console.log(`[checkout-bot] Order placed: ${orderMatch[1]}`);
        return orderMatch[1];
      }
    }

    if (/thank you|order placed|successfully placed|your order is confirmed/i.test(body)) {
      console.log('[checkout-bot] Order confirmed (ID not scraped from page)');
      return 'CONFIRMED';
    }

    throw new Error('Order confirmation not detected — check Chrome window for payment/OTP step');
  }

  // ─── Main Execution Loop ──────────────────────────────────────────────────

  async execute(ctx: OrderRunContext): Promise<void> {
    const { run, account } = ctx;

    try {
      await this.launch(account.proxyUrl);
      await this.login(ctx);
      await this.addAddressFromCheckoutData(ctx);

      const { cartTotal, deliveryDate } = await this.proceedToProductAndSelectDeliveryAddress(ctx);

      await prisma.orderRun.update({
        where: { id: run.id },
        data: {
          status: OrderRunStatus.InCart,
          flipkartOrderId: null,
          cartTotal,
          estimatedDelivery: deliveryDate,
        },
      });
      await this.callbacks.onStatusChange(OrderRunStatus.InCart, {
        step: 'delivery_address_selected',
        cartTotal,
        url: this.page?.url(),
      });
      console.log('[checkout-bot] Stopped after product buy + delivery address select');
      return;

      await this.ensureGstDetails(ctx);
      await this.applyOffers(ctx);
      await this.processPayment(ctx);
      const orderId = await this.placeOrder(ctx);

      await prisma.orderRun.update({
        where: { id: run.id },
        data: {
          status: OrderRunStatus.Success,
          flipkartOrderId: orderId,
        },
      });
      await this.callbacks.onStatusChange(OrderRunStatus.Success, { orderId });
    } catch (error) {
      if (error instanceof DemoRecordingCompleteError) {
        const message = `Demo recording saved. Share log: ${error.logFile}`;
        await prisma.orderRun.update({
          where: { id: run.id },
          data: { status: OrderRunStatus.ManualIntervention, errorMessage: message },
        });
        await this.callbacks.onStatusChange(OrderRunStatus.ManualIntervention, {
          step: 'demo_recording_complete',
          logFile: error.logFile,
          message,
        });
        await this.callbacks.onNotification(
          'demo',
          'Playwright demo complete',
          message,
        );
        return;
      }

      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message !== 'CAPTCHA_BLOCKED') {
        await prisma.orderRun.update({
          where: { id: run.id },
          data: { status: OrderRunStatus.Failed, errorMessage: message },
        });
        await this.callbacks.onStatusChange(OrderRunStatus.Failed, { error: message });
      }
      throw error;
    } finally {
      bankOfferSessionManager.cancel(run.id);
      await this.close();
    }
  }
}
