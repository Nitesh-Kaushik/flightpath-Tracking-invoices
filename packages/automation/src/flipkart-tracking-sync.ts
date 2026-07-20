/**
 * =============================================================================
 * FILE: flipkart-tracking-sync.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: "Run" workflow for the Tracking tab — logs into one Flipkart account
 *       (email + OTP), opens My Orders, then for each order card:
 *         1. Opens the order_details URL directly (no fuzzy header/nav clicks)
 *         2. Reads Flipkart order ID from the URL (?order_id=OD…)
 *         3. Scrapes product / item name, amount, payment
 *         4. Clicks "See All Updates" → Ekart/courier id + latest status
 *            (e.g. "Delivered Wed, 8th Jul '26")
 *       Saves each as a TrackingEntry until the period cutoff or list end.
 *
 * CALLED BY: apps/api/src/jobs/worker.ts (tracking-sync queue)
 *
 * NOTE: Flipkart's Orders page DOM is not officially documented and changes
 *       over time, so extraction below uses generous fallback selectors +
 *       regex scanning of page text rather than brittle single selectors.
 *       If a run stops early or misses a field, check the console log lines
 *       prefixed "[tracking-sync]" — they show the exact step/URL that failed.
 * =============================================================================
 */
import * as fs from 'fs';
import * as path from 'path';
import type { Browser, BrowserContext, BrowserContextOptions, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Account } from '@flipkart/database';
import { prisma } from '@flipkart/database';
import { otpSessionManager } from './otp-session-manager';
import { isOtpPlatformConfigured } from './otp-platform-client';
import { isInstamailWebmailConfigured } from './instamail-otp-client';
import { decryptAccountPassword } from './crypto';
import { requireChromeExecutable } from './chrome-path';

chromium.use(StealthPlugin());

export type TrackingSyncPeriod = '7d' | '30d' | '90d' | 'all';
export type TrackingSyncStatus = 'LoggingIn' | 'Running' | 'Success' | 'Failed';

export interface TrackingSyncProgress {
  ordersScraped: number;
  currentOrderId?: string;
  message: string;
}

export interface TrackingSyncCallbacks {
  onStatusChange: (status: TrackingSyncStatus, meta?: Record<string, unknown>) => Promise<void>;
  onProgress: (progress: TrackingSyncProgress) => Promise<void>;
  onNotification: (type: string, title: string, message: string) => Promise<void>;
  /** Polled inside login/scrape loops — return true to abort the run (Stop button). */
  shouldCancel?: () => boolean;
}

/** Thrown when the user clicks Stop / Stop All — worker treats this as a clean stop, not a failure. */
export class TrackingSyncCancelledError extends Error {
  constructor() {
    super('CANCELLED_BY_USER');
    this.name = 'TrackingSyncCancelledError';
  }
}

interface OrderRow {
  /** Absolute order_details URL (preferred) or list-card href. */
  href: string;
  /** Preview title from the My Orders card (fallback only). */
  text: string;
  /** Order id if already present in the href. */
  orderId: string | null;
  /** Flipkart item_id from order_details URL — distinguishes line items in one order. */
  itemId: string | null;
  /** Flipkart unit_id from order_details URL. */
  unitId: string | null;
  /** Stable key for one line item (order + item/unit), not order alone. */
  lineKey: string;
}

interface ScrapedOrder {
  orderId: string;
  itemId: string | null;
  unitId: string | null;
  lineKey: string;
  productName: string;
  quantity: number | null;
  amount: number | null;
  paymentMode: string | null;
  trackingLabel: string | null;
  deliveryStatus: string;
  orderPlacedDate: Date | null;
  deliveredDate: Date | null;
  orderDetailUrl: string;
  pinCode: string | null;
  gstNumber: string | null;
  deliveryOtp: string | null;
}

/** Flipkart order IDs are "OD" + 18 alphanumeric chars = 20 chars total. */
const ORDER_ID_REGEX = /\bOD[A-Z0-9]{18}\b/i;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Nav / chrome labels that must never be treated as product names. */
const JUNK_PRODUCT_NAME =
  /^(offer zone?|security|help|orders?|home|login|track order|logout|my account|filters?|search|cart|become a seller|more|electronics|appliances|grocery|fashion|flipkart|account)$/i;

const COURIER_REGEX =
  /((?:Ekart|eKart)\s+Logistics|[A-Za-z][A-Za-z\s]{1,30}(?:Logistics|Courier|Express|Xpressbees|Delhivery|Ecom Express|Bluedart|Blue Dart|DTDC|Shadowfax|Shreemaruti))\s*[-–:]\s*([A-Z0-9]{6,30})/i;
/** Explicit tracking / AWB labels on Flipkart order pages. */
const TRACKING_ID_LABEL_REGEX =
  /(?:Tracking\s*(?:ID|Id|No\.?|Number)|AWB(?:\s*(?:No\.?|Number))?|Consignment\s*(?:No\.?|Number)?|Shipment\s*(?:ID|No\.?))\s*[:\-–]?\s*([A-Z0-9]{6,30})/i;

/** Timeline headings inside "See All Updates" modal (latest = last match). */
const TIMELINE_STATUS_REGEX =
  /((?:Delivered|Out\s+For\s+Delivery|Arriving|Expected\s+by|Delivery\s+by|Shipped|Packed|Ready\s+for\s+[Dd]ispatch|Order\s+Confirmed|Order\s+Received|Cancelled|Returned)[^\n]{0,60})/gi;

const QUANTITY_REGEX =
  /(?:Qty|Quantity)\s*[:\-x×]?\s*(\d+)|(?:^|\s)[x×]\s*(\d+)(?:\s|$)|(\d+)\s*(?:Qty|Quantity)\b|Items?\s*[:\-]?\s*(\d+)/i;
const AMOUNT_REGEX =
  /(?:Total\s*amount|Order\s*Total|Amount\s*Paid|Total\s*Paid|Paid\s*Amount|Special\s*price|Grand\s*Total|Payable\s*Amount)\s*[:\-]?\s*₹\s*([\d,]+(?:\.\d+)?)/i;
const PAYMENT_MODE_REGEX =
  /(Cash on Delivery|COD|Prepaid|Credit Card|Debit Card|UPI|PhonePe|Google Pay|GPay|Paytm|Net ?Banking|Wallet|Gift\s*Card|Flipkart\s*Pay\s*Later|EMI|Card)/i;
const WEAK_PRODUCT_LINE =
  /^(color|size|seller|qty|quantity|offer|delivery|ordered|delivered|cancelled|status)\s*:/i;
/** Indian GSTIN (15 chars). */
const GSTIN_REGEX = /\b(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9])\b/i;
/** 6-digit PIN near delivery / address labels. */
const PINCODE_REGEX =
  /(?:Pin\s*code|Pincode|PIN\s*code|Delivery\s*(?:to|at|pincode)|Deliver\s+to|Shipping(?:\s+address)?|Delivered\s+to)\s*[:\-]?\s*[^\d]{0,40}?(\d{6})\b/i;
const PINCODE_ADDRESS_TAIL_REGEX = /(?:^|[\s,\-–])([1-9]\d{5})\b(?=\s*(?:Phone|Mobile|Ph\.|GST|Payment|Order|India|$))/im;
const DELIVERY_OTP_REGEX =
  /(?:Delivery\s*(?:Verification|OTP|PIN|Code)|OTP\s*for\s*delivery|Verification\s*(?:PIN|code))\s*[:\-]?\s*(\d{4,6})\b/i;
/** Stop status text before Flipkart chrome that often concatenates into the same line. */
const STATUS_TRAILING_JUNK = /\s*(?:GST|Payment|Invoice|Seller|Qty|Color|Size|Download|Rate|Return|Help|Track|Order\s*ID|₹).*$/i;
const LOGIN_URL_REGEX = /\/login(\/|$|\?)/i;
/** Flipkart My Orders list — used after login and for scraping. */
const ORDERS_LIST_URL = 'https://www.flipkart.com/account/orders?link=home_orders';
const FLIPKART_HOME_URL = 'https://www.flipkart.com';
const LOGIN_PAGE_URL = 'https://www.flipkart.com/account/login';

const MAX_ORDERS_SAFETY_CAP = 60;

export class FlipkartTrackingSyncBot {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

  constructor(private readonly callbacks: TrackingSyncCallbacks) {}

  private buildContextOptions(
    proxyUrl?: string | null,
    storageState?: BrowserContextOptions['storageState'],
  ): BrowserContextOptions {
    const options: BrowserContextOptions = {
      viewport: null,
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      geolocation: undefined,
      permissions: [],
    };
    if (proxyUrl) options.proxy = { server: proxyUrl };
    if (storageState) options.storageState = storageState;
    return options;
  }

  /**
   * Stop Flipkart's "wants to know your location" native Chrome prompt from
   * ever appearing — it floats over the page and can intercept the bot's
   * next click, sending it to a random link underneath instead.
   */
  private async suppressGeolocationPrompt(): Promise<void> {
    await this.context?.addInitScript(() => {
      const deny = (_success: unknown, error?: (err: { code: number; message: string }) => void) => {
        error?.({ code: 1, message: 'Geolocation denied by automation' });
      };
      Object.defineProperty(window.navigator, 'geolocation', {
        configurable: true,
        value: { getCurrentPosition: deny, watchPosition: () => 0, clearWatch: () => {} },
      });
    });
  }

  async launch(proxyUrl?: string | null): Promise<void> {
    const executablePath = requireChromeExecutable();
    // Tracking sync opens a visible Chrome window (OTP + scrape). Opt into
    // headless only with TRACKING_SYNC_HEADLESS=true.
    const headless = process.env.TRACKING_SYNC_HEADLESS === 'true';
    console.log(`[tracking-sync] Launching Chrome headless=${headless} path=${executablePath}`);
    this.browser = await chromium.launch({
      headless,
      executablePath,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--start-maximized',
        '--start-fullscreen',
      ],
    });
    this.context = await this.browser.newContext(this.buildContextOptions(proxyUrl));
    await this.suppressGeolocationPrompt();
    this.page = await this.context.newPage();
    try {
      const session = await this.context.newCDPSession(this.page);
      const { windowId } = (await session.send('Browser.getWindowForTarget')) as { windowId: number };
      await session.send('Browser.setWindowBounds', {
        windowId,
        bounds: { windowState: 'fullscreen' },
      });
    } catch {
      /* non-fatal */
    }
  }

  async close(): Promise<void> {
    await this.context?.close().catch(() => {});
    await this.browser?.close().catch(() => {});
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  private async randomDelay(minMs = 100, maxMs = 400): Promise<void> {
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
        /* try next */
      }
    }
    throw new Error(`Could not fill field: ${list[0]}`);
  }

  /**
   * Anything that isn't the shopping/orders flow — help centre, seller pages,
   * or the cross-sell micro-sites (Flights, Bus tickets, Insurance, etc.)
   * reachable from the "More" menu. Never scrape here, always navigate back.
   */
  private isBlockedFlipkartPage(url: string): boolean {
    return /helpcentre|\/help\/|full-image|seller\.flipkart|customercare|\/travel\/|flights|bus-tickets|insurance|\/rewards\/games|flipkart\.com\/[a-z-]*hotel|\/offers|\/account\/security|\/plus|\/pages\//i.test(
      url,
    );
  }

  /** True only on a real order detail page (not My Orders list / help / offers). */
  private isOrderDetailPage(url: string): boolean {
    return /\/order_details/i.test(url) && /order_id=/i.test(url);
  }

  /** If a stray click landed us on Help Centre etc., go straight back to where we should be. */
  private async recoverFromBlockedPage(targetUrl: string, reason: string): Promise<boolean> {
    const page = this.page!;
    if (!this.isBlockedFlipkartPage(page.url())) return false;
    console.warn(`[tracking-sync] Landed on blocked page (${reason}) — url=${page.url()} — recovering to ${targetUrl}`);
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(700);
    return true;
  }

  private async dismissPopups(): Promise<void> {
    const page = this.page!;
    for (const sel of [
      'button:has-text("✕")',
      'text=Not now',
      'text=Skip',
      'text=No thanks',
      'text=Maybe later',
    ]) {
      await page.locator(sel).first().click({ timeout: 700 }).catch(() => {});
    }
    await page.keyboard.press('Escape').catch(() => {});
  }

  /**
   * Known selectors for Flipkart's email/mobile login field.
   * Deliberately narrow — a generic "first text input on the page" selector
   * can accidentally match the header SEARCH BAR and send the bot off to
   * search results / Help Centre instead of the login form.
   */
  private emailInputSelectors(): string[] {
    return [
      "xpath=//input[following-sibling::label[contains(., 'Email') or contains(., 'Mobile')]]",
      'input[type="text"][class*="r4vIwl"]',
      'input[placeholder*="Email" i]',
      'input[placeholder*="Mobile" i]',
      'input[type="email"]',
      'input[name="email"]',
      'input[autocomplete="email"]',
      'input[autocomplete="username"]',
    ];
  }

  private async isEmailInputVisible(): Promise<boolean> {
    const page = this.page!;
    for (const sel of this.emailInputSelectors()) {
      if (await page.locator(sel).first().isVisible({ timeout: 800 }).catch(() => false)) return true;
    }
    return false;
  }

  private async fillEmailInput(email: string): Promise<boolean> {
    const page = this.page!;
    for (const sel of this.emailInputSelectors()) {
      try {
        const loc = page.locator(sel).first();
        await loc.waitFor({ state: 'visible', timeout: 3000 });
        await loc.click({ timeout: 1500 }).catch(() => {});
        await loc.fill(email, { timeout: 3000 });
        const value = await loc.inputValue().catch(() => '');
        if (value.trim().length > 0) return true;
      } catch {
        /* try next */
      }
    }
    return false;
  }

  /**
   * Click "Request OTP" / "Continue" on the login form only.
   * Deliberately excludes generic "first button in any form" fallbacks —
   * those can hit the header search button and send the bot off-page.
   */
  private async clickRequestOtp(): Promise<boolean> {
    const page = this.page!;
    const selectors = [
      "xpath=//button[normalize-space()='Request OTP']",
      'text=Request OTP',
      "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'REQUEST OTP')]",
      "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'GET OTP')]",
      "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'SEND OTP')]",
      "xpath=//button[normalize-space()='CONTINUE']",
      "xpath=//button[normalize-space()='Continue']",
    ];
    for (const sel of selectors) {
      try {
        await page.locator(sel).first().click({ timeout: 4000 });
        return true;
      } catch {
        /* try next */
      }
    }
    return false;
  }

  /** Click the header "Login" link/button only — never footer/help links with similar text. */
  private async clickHeaderLogin(): Promise<boolean> {
    const page = this.page!;
    const clicked = await page.evaluate(() => {
      const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
      const isInSafeZone = (el: Element): boolean => {
        let cur: Element | null = el;
        while (cur) {
          if (cur.tagName === 'FOOTER') return false;
          const cls = (cur.className ?? '').toString().toLowerCase();
          if (/footer|help/i.test(cls)) return false;
          cur = cur.parentElement;
        }
        return true;
      };

      const candidates = [...document.querySelectorAll('button, a, div, span')].filter((el) => {
        const t = norm(el.textContent ?? '');
        if (t !== 'Login' && t !== 'LOGIN') return false;
        const href = (el as HTMLAnchorElement).getAttribute?.('href') ?? '';
        if (/help/i.test(href)) return false;
        return isInSafeZone(el);
      });

      const btn = candidates[0] as HTMLElement | undefined;
      if (!btn) return false;
      btn.click();
      return true;
    });
    return clicked;
  }

  /**
   * Relaxed logged-in check — never navigates away, safe to poll every couple
   * seconds while the user is typing an OTP in the visible Chrome window.
   */
  private async isLoggedIn(): Promise<boolean> {
    const page = this.page!;
    if (await this.isAwaitingOtp()) return false;

    for (const sel of ['text=My Account', 'text=Logout', 'text=Log Out', '[title="My Account"]', 'a[href*="/account"]']) {
      if (await page.locator(sel).first().isVisible({ timeout: 1200 }).catch(() => false)) return true;
    }

    // Fallback: no OTP boxes, not on a /login URL, and the normal Flipkart
    // search bar / header is present — good enough signal without navigating.
    if (!LOGIN_URL_REGEX.test(page.url())) {
      const hasChrome = await page
        .locator('input[title="Search for Products, Brands and More"], input[name="q"], a[href="/"]')
        .first()
        .isVisible({ timeout: 1200 })
        .catch(() => false);
      if (hasChrome) return true;
    }

    return false;
  }

  /** True while Flipkart login/OTP screen is still showing. */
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

  /** Navigate to orders page — definitive login check (same as checkout bot). */
  private async verifyLoggedInViaAccountPage(): Promise<boolean> {
    const page = this.page!;
    const returnUrl = page.url();
    try {
      await page.goto(ORDERS_LIST_URL, {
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

  private async saveSession(accountId: string): Promise<void> {
    if (!this.context) return;
    const state = await this.context.storageState();
    await prisma.account.update({
      where: { id: accountId },
      data: { storageState: state as object, lastLoginAt: new Date(), status: 'Active' },
    });
  }

  /** Save a screenshot for debugging when a step fails — path is included in the thrown error. */
  private async takeDebugScreenshot(label: string): Promise<string | null> {
    const page = this.page;
    if (!page) return null;
    try {
      const dir = path.resolve(__dirname, '../../..', 'logs', 'tracking-sync-debug');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const file = path.join(dir, `${stamp}-${label}.png`);
      await page.screenshot({ path: file, timeout: 5000 }).catch(() => {});
      return file;
    } catch {
      return null;
    }
  }

  private checkCancelled(): void {
    if (this.callbacks.shouldCancel?.()) {
      throw new TrackingSyncCancelledError();
    }
  }

  // ─── Authentication (aligned with Processing Orders / checkout bot) ───────

  /** Fresh email + Instamail/SMS OTP login — same flow as Processing Orders. */
  private async login(account: Account, _syncRunId: string): Promise<void> {
    await this.callbacks.onStatusChange('LoggingIn', { step: 'login_start' });
    this.checkCancelled();

    const page = this.page!;

    await this.context!.clearCookies();
    console.log(`[tracking-sync] Flipkart login for ${account.email}…`);
    await page.goto(LOGIN_PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await this.dismissPopups();
    await this.recoverFromBlockedPage(LOGIN_PAGE_URL, 'after opening login page');

    const emailSelectors = [
      "xpath=//input[following-sibling::label[contains(., 'Email') or contains(., 'Mobile')]]",
      'input[type="text"][class*="r4vIwl"]',
      'input[type="email"]',
      'input[name="email"]',
      'input[autocomplete="email"]',
      ...this.emailInputSelectors(),
    ];

    await this.fastFill(emailSelectors, account.email);
    await this.randomDelay(50, 100);

    const otpClicked = await this.clickRequestOtp();
    if (!otpClicked) {
      const screenshot = await this.takeDebugScreenshot('request-otp-not-found');
      throw new Error(`Could not click "Request OTP" — url=${page.url()} screenshot=${screenshot ?? 'n/a'}`);
    }
    await page.waitForTimeout(1200);
    await this.recoverFromBlockedPage(LOGIN_PAGE_URL, 'after clicking Request OTP');

    const sessionId = await otpSessionManager.createSession(account.email, null);
    otpSessionManager.startAutoOtpPolls(sessionId, account);
    const hasAutoOtp =
      Boolean(account.otpKey) ||
      isOtpPlatformConfigured() ||
      (isInstamailWebmailConfigured() && Boolean(decryptAccountPassword(account)));
    await this.callbacks.onNotification(
      'OTP_WAITING',
      'OTP required for tracking sync',
      hasAutoOtp
        ? `Auto OTP (Instamail/SMS) for ${account.email} — or type in Chrome / Tracking page`
        : `Enter OTP on the Tracking page OR type it in the Chrome window for ${account.email}`,
    );
    await this.callbacks.onStatusChange('LoggingIn', { step: 'awaiting_otp', otpSessionId: sessionId });

    console.log('[tracking-sync] Waiting for OTP — Instamail webmail + SMS + manual fallback…');
    const otp = await this.waitForOtpOrBrowserLogin(sessionId);
    if (otp) await this.fillOtpOnPage(otp);

    await this.waitUntilLoginConfirmed(account.id);
    await this.navigateToOrdersList();
    await this.callbacks.onStatusChange('Running', { step: 'login_done' });
  }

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
        console.log('[tracking-sync] OTP received — filling automatically');
        finish(otp);
      };

      const timer = setTimeout(() => {
        fail(
          new Error(
            `OTP timeout — submit OTP on Tracking page or type in Chrome within ${timeoutMs / 1000}s`,
          ),
        );
      }, timeoutMs);

      const pollLogin = setInterval(async () => {
        try {
          if (this.callbacks.shouldCancel?.()) {
            fail(new TrackingSyncCancelledError());
            return;
          }
          // Cross-process: OTP submitted on Tracking page is stored in DB by the API.
          const dbOtp = await otpSessionManager.readResolvedOtp(sessionId);
          if (dbOtp) {
            console.log('[tracking-sync] OTP received from DB (manual / webhook) — filling automatically');
            otpSessionManager.stopAllPolls(sessionId);
            finish(dbOtp);
            return;
          }
          if (await this.isAwaitingOtp()) return;
          if (await this.verifyLoggedInViaAccountPage()) {
            console.log('[tracking-sync] Manual OTP login verified via account page');
            finish(null);
          }
        } catch {
          /* page may be navigating */
        }
      }, 1500);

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
      ).catch(() => page.fill("input[type='tel'], input[autocomplete='one-time-code']", otp));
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
        /* try next */
      }
    }

    await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
  }

  private async waitUntilLoginConfirmed(accountId: string): Promise<void> {
    const page = this.page!;
    const timeoutMs = Number(process.env.OTP_TIMEOUT_MS ?? 300_000);
    const start = Date.now();

    console.log('[tracking-sync] OTP gate — waiting for login confirmation…');
    await page.bringToFront();

    while (Date.now() - start < timeoutMs) {
      this.checkCancelled();

      if (await this.isAwaitingOtp()) {
        await page.waitForTimeout(1000);
        continue;
      }

      if (await this.verifyLoggedInViaAccountPage()) {
        await this.saveSession(accountId);
        console.log('[tracking-sync] Login confirmed — orders page reachable');
        return;
      }

      await page.waitForTimeout(1200);
    }

    const screenshot = await this.takeDebugScreenshot('login-not-confirmed');
    throw new Error(
      `Login not confirmed — enter OTP in Chrome or Tracking page. url=${page.url()} screenshot=${screenshot ?? 'n/a'}`,
    );
  }

  // ─── Period cutoff ──────────────────────────────────────────────────────

  private computeCutoff(period: TrackingSyncPeriod): Date | null {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : null;
    return days ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : null;
  }

  private parseOrderDate(text: string): Date | null {
    // "8 Jul 2026" / "8th Jul '26" / "06 Jul, 2026"
    let m = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})[a-z]*\.?,?\s+'?(\d{2,4})/i);
    if (m) {
      const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
      if (month >= 0) {
        let year = Number(m[3]);
        if (year < 100) year += 2000;
        const d = new Date(year, month, Number(m[1]));
        if (!Number.isNaN(d.getTime())) return d;
      }
    }
    // "Jul 08" / "Jul 08, 2026"
    m = text.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+'?(\d{2,4}))?/i);
    if (m) {
      const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
      if (month >= 0) {
        let year = m[3] ? Number(m[3]) : new Date().getFullYear();
        if (year < 100) year += 2000;
        const d = new Date(year, month, Number(m[2]));
        if (!Number.isNaN(d.getTime())) return d;
      }
    }
    return null;
  }

  // ─── Orders list navigation ─────────────────────────────────────────────

  /**
   * Click a link whose href is literally .../account/orders — no hovering,
   * no fuzzy text matching. Hovering over header/account icons revealed
   * unrelated mega-menus (Flights, Bus tickets…) in testing, so this only
   * clicks when the exact destination is already visible without any
   * interaction. Anything less certain falls straight back to a URL jump.
   */
  private async clickIntoOrdersSection(): Promise<boolean> {
    const page = this.page!;
    const clicked = await page
      .evaluate(() => {
        const link = [...document.querySelectorAll('a[href]')].find((a) =>
          /\/account\/orders/i.test(a.getAttribute('href') ?? ''),
        ) as HTMLElement | undefined;
        if (!link) return false;
        link.click();
        return true;
      })
      .catch(() => false);

    if (!clicked) return false;
    await page.waitForTimeout(900);
    return /\/account\/orders/i.test(page.url());
  }

  /** Open My Orders list at the canonical URL after login. */
  private async navigateToOrdersList(): Promise<void> {
    const page = this.page!;
    this.checkCancelled();
    console.log(`[tracking-sync] Navigating to orders: ${ORDERS_LIST_URL}`);
    await page.goto(ORDERS_LIST_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForLoadState('domcontentloaded', { timeout: 8000 }).catch(() => {});
    await this.dismissPopups();
    await this.recoverFromBlockedPage(ORDERS_LIST_URL, 'after opening orders list');

    if (LOGIN_URL_REGEX.test(page.url()) || (await this.isAwaitingOtp())) {
      throw new Error('Not logged in — orders page redirected to login. Enter OTP in Chrome and retry.');
    }
  }

  private async goToOrdersList(): Promise<void> {
    const page = this.page!;
    if (!/\/account\/orders/i.test(page.url())) {
      await this.navigateToOrdersList();
      return;
    }
    await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
    await this.dismissPopups();
    await this.recoverFromBlockedPage(ORDERS_LIST_URL, 'while on orders list');
  }

  /**
   * Scroll My Orders so Flipkart lazy-loads older cards (last 3 months often needs this).
   */
  private async loadMoreOrdersOnList(): Promise<void> {
    const page = this.page!;
    let prevCount = 0;
    for (let i = 0; i < 8; i++) {
      const count = await page.locator('a[href*="order_details"], a[href*="order_id="]').count().catch(() => 0);
      if (count > 0 && count === prevCount && i > 1) break;
      prevCount = count;
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)).catch(() => {});
      await page.waitForTimeout(700);
      const loadMore = page
        .locator('text=/^(Load more|Show more|View more)$/i')
        .or(page.getByRole('button', { name: /load more|show more|view more/i }))
        .first();
      if (await loadMore.isVisible({ timeout: 400 }).catch(() => false)) {
        await loadMore.click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(800);
      }
    }
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
    await page.waitForTimeout(300);
  }

  /**
   * Collect My Orders cards accurately.
   * Prefer real `order_details?order_id=` links inside the main list (never header/nav).
   * Keep every item_id/unit_id row — same OD… with similar products must not collapse.
   * Returns stable hrefs so the sync loop can `goto` each order (no fuzzy clicks).
   */
  private async collectOrderRows(): Promise<OrderRow[]> {
    const page = this.page!;
    await page.waitForSelector('body', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(600);

    let rows = await page.evaluate(() => {
      const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
      const JUNK =
        /^(offer zone?|security|help|orders?|home|login|track order|logout|my account|filters?|search|cart|become a seller|more|electronics|appliances|grocery|fashion|flipkart|account|delivered|cancelled|returned|on the way)$/i;

      const isChromeChrome = (el: Element | null): boolean => {
        let n: Element | null = el;
        while (n) {
          const tag = n.tagName?.toLowerCase();
          if (tag === 'header' || tag === 'nav' || tag === 'footer' || tag === 'aside') return true;
          const role = n.getAttribute?.('role') ?? '';
          if (role === 'navigation' || role === 'banner' || role === 'contentinfo') return true;
          const cls = (n.getAttribute?.('class') ?? '').toLowerCase();
          if (/\b(header|navbar|footer|mega.?menu)\b/.test(cls)) return true;
          n = n.parentElement;
        }
        return false;
      };

      const abs = (href: string): string => {
        try {
          return new URL(href, location.origin).href;
        } catch {
          return href;
        }
      };

      const parseIds = (href: string) => {
        try {
          const u = new URL(href, location.origin);
          const orderId = (u.searchParams.get('order_id') || '').toUpperCase() || null;
          const itemId = u.searchParams.get('item_id');
          const unitId = u.searchParams.get('unit_id');
          const lineKey = [orderId, itemId, unitId].filter(Boolean).join('|') || href;
          return { orderId: orderId && /^OD[A-Z0-9]{18}$/i.test(orderId) ? orderId : orderId, itemId, unitId, lineKey };
        } catch {
          return { orderId: null as string | null, itemId: null as string | null, unitId: null as string | null, lineKey: href };
        }
      };

      const productTextFrom = (el: Element): string => {
        const raw = norm(el.textContent ?? '');
        const lines = raw
          .split(/\n|(?=Color:)|(?=Seller:)|(?=₹)/)
          .map(norm)
          .filter((l) => l.length >= 8 && l.length <= 160 && !JUNK.test(l) && !/^₹/.test(l) && !/^OD[A-Z0-9]/i.test(l));
        const best = [...lines].sort((a, b) => b.length - a.length)[0];
        return best ?? '';
      };

      const seen = new Set<string>();
      const out: {
        href: string;
        text: string;
        orderId: string | null;
        itemId: string | null;
        unitId: string | null;
        lineKey: string;
      }[] = [];

      const push = (hrefRaw: string, text: string) => {
        const href = abs(hrefRaw);
        if (!/order_details|order_id=/i.test(href)) return;
        const ids = parseIds(href);
        // Dedupe by full line item (order+item+unit), NOT order alone
        if (seen.has(ids.lineKey) || seen.has(href)) return;
        seen.add(ids.lineKey);
        seen.add(href);
        const clean = norm(text).slice(0, 160);
        out.push({
          href,
          text: clean && !JUNK.test(clean) ? clean : ids.orderId ?? 'Order',
          orderId: ids.orderId,
          itemId: ids.itemId,
          unitId: ids.unitId,
          lineKey: ids.lineKey,
        });
      };

      for (const a of document.querySelectorAll('a[href*="order_details"], a[href*="order_id="]')) {
        if (isChromeChrome(a)) continue;
        push(a.getAttribute('href') ?? '', productTextFrom(a));
      }

      if (out.length === 0) {
        for (const el of document.querySelectorAll('div, li, article, a')) {
          if (isChromeChrome(el)) continue;
          const t = norm(el.textContent ?? '');
          if (t.length < 25 || t.length > 900) continue;
          if (!/\b(Delivered on|Ordered on|Cancelled|Arriving|Out for delivery|Order Confirmed)\b/i.test(t)) {
            continue;
          }
          const link =
            (el.closest('a[href]') as HTMLAnchorElement | null) ||
            (el.querySelector('a[href*="order_details"], a[href*="order_id="]') as HTMLAnchorElement | null);
          const href = link?.getAttribute('href') ?? '';
          if (!href || !/order_details|order_id=/i.test(href)) continue;
          push(href, productTextFrom(el));
        }
      }

      return out;
    });

    if (rows.length === 0) {
      console.warn('[tracking-sync] DOM evaluate found 0 order_details links — trying Playwright locator fallback');
      const links = page.locator('a[href*="order_details"], a[href*="order_id="]');
      const count = await links.count().catch(() => 0);
      const seen = new Set<string>();
      const fallback: OrderRow[] = [];
      for (let i = 0; i < Math.min(count, MAX_ORDERS_SAFETY_CAP); i++) {
        const href = await links.nth(i).getAttribute('href').catch(() => null);
        if (!href || !/order_details|order_id=/i.test(href)) continue;
        let absolute = href;
        try {
          absolute = new URL(href, 'https://www.flipkart.com').href;
        } catch {
          /* keep */
        }
        const ids = this.parseOrderDetailIds(absolute);
        if (seen.has(ids.lineKey)) continue;
        seen.add(ids.lineKey);
        const text = ((await links.nth(i).innerText().catch(() => '')) || ids.orderId || 'Order')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);
        fallback.push({
          href: absolute,
          text,
          orderId: ids.orderId,
          itemId: ids.itemId,
          unitId: ids.unitId,
          lineKey: ids.lineKey,
        });
      }
      rows = fallback;
    }

    console.log(`[tracking-sync] Collected ${rows.length} order line(s) from My Orders (item-aware)`);
    return rows;
  }

  /** Open one order by URL — avoids fuzzy link clicks that hit Offer Zone / Security / header. */
  private async openOrderDetail(row: OrderRow): Promise<boolean> {
    const page = this.page!;
    const target = row.href;
    console.log(`[tracking-sync] goto order detail: ${target}`);
    await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
    await this.dismissPopups();

    if (this.isOrderDetailPage(page.url())) return true;

    // Soft fallback: click the card text only inside the orders main area (never global first match)
    if (/\/account\/orders/i.test(page.url()) && row.text) {
      const safe = row.text.slice(0, 48).replace(/["\\]/g, '');
      const scoped = page.locator('a[href*="order_details"], a[href*="order_id="]').filter({ hasText: safe }).first();
      const clicked = await scoped.click({ timeout: 5000 }).then(() => true).catch(() => false);
      if (clicked) {
        await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
        await this.dismissPopups();
      }
    }

    return this.isOrderDetailPage(page.url());
  }

  private extractOrderId(source: string): string | null {
    return this.parseOrderDetailIds(source).orderId;
  }

  /** Parse Flipkart order_details query — one Flipkart order can have many item/unit rows. */
  private parseOrderDetailIds(source: string): {
    orderId: string | null;
    itemId: string | null;
    unitId: string | null;
    lineKey: string;
  } {
    let orderId: string | null = null;
    let itemId: string | null = null;
    let unitId: string | null = null;
    try {
      const u = new URL(source, 'https://www.flipkart.com');
      const oid = u.searchParams.get('order_id');
      if (oid && ORDER_ID_REGEX.test(oid)) orderId = oid.toUpperCase();
      itemId = u.searchParams.get('item_id');
      unitId = u.searchParams.get('unit_id');
    } catch {
      /* not a URL */
    }
    if (!orderId) {
      const m = source.match(ORDER_ID_REGEX);
      orderId = m ? m[0].toUpperCase() : null;
    }
    const lineKey = [orderId, itemId, unitId].filter(Boolean).join('|') || source;
    return { orderId, itemId, unitId, lineKey };
  }

  private buildTrackingEntryId(accountId: string, data: Pick<ScrapedOrder, 'orderId' | 'itemId' | 'unitId' | 'lineKey'>): string {
    // MUST include unit_id when present — same item_id with different units was overwriting rows
    // (22 scraped → only ~8 persisted). Prefer full lineKey = order|item|unit.
    const fromKey = (data.lineKey || '').replace(/\|/g, '-');
    const parts = [data.itemId, data.unitId].filter(Boolean).join('-');
    const suffix = fromKey || parts || data.orderId;
    return `${accountId}-${suffix}`.slice(0, 190);
  }

  private async extractProductName(fallback: string): Promise<string> {
    const page = this.page!;

    const fromDom = await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const JUNK =
          /^(offer zone?|security|help|orders?|home|login|track order|logout|my account|filters?|search|cart|become a seller|more|electronics|appliances|grocery|fashion|flipkart|account|delivered|cancelled)$/i;
        const WEAK = /^(color|size|seller|qty|quantity|offer|delivery|ordered|delivered|cancelled|status)\s*:/i;

        // Best signal: text immediately above "Seller:" / "Color:"
        const body = document.body?.innerText ?? '';
        const sellerIdx = body.search(/\n\s*Seller\s*:/i);
        if (sellerIdx > 0) {
          const before = body.slice(Math.max(0, sellerIdx - 500), sellerIdx);
          const lines = before
            .split('\n')
            .map(norm)
            .filter(
              (l) =>
                l.length >= 12 &&
                l.length <= 220 &&
                !JUNK.test(l) &&
                !WEAK.test(l) &&
                !/^Home\b/i.test(l) &&
                !/^My Account/i.test(l) &&
                !/^My Orders/i.test(l) &&
                !/^OD[A-Z0-9]/i.test(l) &&
                !/^₹/.test(l) &&
                !/^Color\s*:/i.test(l),
            );
          if (lines.length) return lines[lines.length - 1].slice(0, 200);
        }

        // Secondary: long title-ish nodes near product image
        const candidates: string[] = [];
        for (const el of document.querySelectorAll('h1, h2, [class*="title"], [class*="Title"]')) {
          const t = norm(el.textContent ?? '');
          if (t.length >= 12 && t.length <= 220 && !JUNK.test(t) && !WEAK.test(t)) candidates.push(t);
        }
        candidates.sort((a, b) => b.length - a.length);
        return candidates[0]?.slice(0, 200) ?? '';
      })
      .catch(() => '');

    const cleanFallback =
      fallback && !JUNK_PRODUCT_NAME.test(fallback) && !WEAK_PRODUCT_LINE.test(fallback) ? fallback.slice(0, 200) : '';
    if (fromDom && !JUNK_PRODUCT_NAME.test(fromDom) && !WEAK_PRODUCT_LINE.test(fromDom)) return fromDom;
    if (cleanFallback) return cleanFallback;
    return fromDom || fallback.slice(0, 200) || 'Unknown product';
  }

  private async extractOrderPlacedDate(bodyText: string): Promise<Date | null> {
    const labelled = bodyText.match(
      /Order(?:ed)?\s*(?:placed|on)?\s*[:\-]?\s*((?:[A-Za-z]{3},?\s+)?\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}[a-z]*\.?,?\s+'?\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2}(?:,?\s+\d{4})?)/i,
    );
    if (labelled) return this.parseOrderDate(labelled[1]);
    // Timeline "Order Confirmed … Jul 06"
    const confirmed = bodyText.match(/Order\s+Confirmed[^\n]{0,40}?((?:[A-Za-z]{3},?\s+)?\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}|[A-Za-z]{3}\s+\d{1,2})/i);
    if (confirmed) return this.parseOrderDate(confirmed[1]);
    return this.parseOrderDate(bodyText.slice(0, 3000));
  }

  private extractDeliveredDate(bodyText: string): Date | null {
    const m = bodyText.match(
      /Delivered(?:\s+on)?\s*[:\-]?\s*((?:[A-Za-z]{3},?\s+)?\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}[a-z]*\.?,?\s+'?\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2}(?:,?\s+\d{4})?)/i,
    );
    return m ? this.parseOrderDate(m[1]) : null;
  }

  private extractQuantity(bodyText: string): number | null {
    const m = bodyText.match(QUANTITY_REGEX);
    const raw = m?.[1] ?? m?.[2] ?? m?.[3] ?? m?.[4];
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 && n < 10_000 ? n : null;
  }

  /** Parse courier / AWB / tracking id from free text carefully (avoid order IDs). */
  private parseTrackingLabel(text: string): string | null {
    if (!text) return null;
    const labelled = text.match(TRACKING_ID_LABEL_REGEX);
    if (labelled?.[1] && !/^OD/i.test(labelled[1])) {
      return labelled[1].toUpperCase();
    }
    const courier = text.match(COURIER_REGEX);
    if (courier) {
      const name = courier[1].replace(/\s+/g, ' ').trim();
      const code = courier[2].trim().toUpperCase();
      if (!/^OD/i.test(code)) return `${name} - ${code}`;
    }
    // Bare Flipkart/Ekart style codes near "track"
    const nearTrack = text.match(
      /(?:track|courier|logistics|awb)[^\n]{0,40}?\b((?:FMPP|FMPC|FK|EK|SF|DL|XP)[A-Z0-9]{6,20})\b/i,
    );
    if (nearTrack?.[1]) return nearTrack[1].toUpperCase();
    return null;
  }

  private extractAmount(bodyText: string): number | null {
    const m = bodyText.match(AMOUNT_REGEX);
    if (m) return parseFloat(m[1].replace(/,/g, ''));
    // Price next to product on detail page is usually the paid amount (not listing MRP)
    const nearProduct = bodyText.match(/(?:Seller\s*:|Color\s*:)[\s\S]{0,120}?₹\s*([\d,]+(?:\.\d+)?)/i);
    if (nearProduct) return parseFloat(nearProduct[1].replace(/,/g, ''));
    // Last resort: first substantial ₹ amount on the page (skip tiny fees)
    const all = [...bodyText.matchAll(/₹\s*([\d,]+(?:\.\d+)?)/g)]
      .map((x) => parseFloat(x[1].replace(/,/g, '')))
      .filter((n) => Number.isFinite(n) && n >= 1);
    if (all.length) {
      // Prefer the largest labelled-looking amount (often order total)
      return Math.max(...all);
    }
    return null;
  }

  private extractPaymentMode(bodyText: string): string | null {
    const m = bodyText.match(PAYMENT_MODE_REGEX);
    if (!m) return null;
    const raw = m[1].replace(/\s+/g, ' ').trim();
    if (/^COD$/i.test(raw)) return 'Cash on Delivery';
    if (/^GPay$/i.test(raw)) return 'Google Pay';
    return raw;
  }

  /**
   * Click "See All Updates", scrape Ekart/courier line + latest timeline status
   * (e.g. "Delivered Wed, 8th Jul '26"), then close the modal.
   */
  private async extractTrackingUpdates(orderDetailUrl: string): Promise<{
    trackingLabel: string | null;
    lastUpdate: string | null;
    deliveredDate: Date | null;
  }> {
    const page = this.page!;

    const seeAll = page
      .locator('text=/^See All Updates/i')
      .or(page.locator('text=/^See all updates/i'))
      .or(page.getByRole('link', { name: /See All Updates/i }))
      .or(page.getByRole('button', { name: /See All Updates/i }))
      .first();

    if (await seeAll.isVisible({ timeout: 2500 }).catch(() => false)) {
      await seeAll.click({ timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(700);
    } else {
      // Fallback selectors
      for (const sel of ['text=View all updates', 'text=Track Order', 'text=See All Updates >']) {
        const loc = page.locator(sel).first();
        if (await loc.isVisible({ timeout: 800 }).catch(() => false)) {
          await loc.click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(700);
          break;
        }
      }
    }

    await this.recoverFromBlockedPage(orderDetailUrl, 'after clicking See All Updates');

    const modalText = await page
      .evaluate(() => {
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
        const dialog =
          document.querySelector('[role="dialog"]') ||
          document.querySelector('[class*="modal"]') ||
          document.querySelector('[class*="Modal"]');
        if (dialog) return norm((dialog as HTMLElement).innerText ?? '');
        // Heuristic: largest on-screen panel that mentions Logistics / Delivered / Tracking
        let best = '';
        for (const el of document.querySelectorAll('div')) {
          const t = (el as HTMLElement).innerText ?? '';
          if (t.length < 40 || t.length > 8000) continue;
          if (!/(Logistics|Courier|Delivered|Out For Delivery|Tracking\s*ID|AWB|Ekart|eKart)/i.test(t)) continue;
          if (t.length > best.length) best = t;
        }
        return best || norm(document.body?.innerText ?? '');
      })
      .catch(() => '');

    // Prefer labelled Tracking ID / AWB, then "Courier - CODE"
    let trackingLabel = this.parseTrackingLabel(modalText);
    if (!trackingLabel) {
      const bodyText = await page.locator('body').innerText().catch(() => '');
      trackingLabel = this.parseTrackingLabel(bodyText);
    }

    const timeline = [...modalText.matchAll(TIMELINE_STATUS_REGEX)].map((m) => m[1].replace(/\s+/g, ' ').trim());
    // Prefer Cancelled, then Delivered, else last timeline heading
    const cancelledLine = [...timeline].reverse().find((t) => /^Cancelled\b/i.test(t));
    const deliveredLine = [...timeline].reverse().find((t) => /^Delivered\b/i.test(t));
    const lastUpdate = cancelledLine ?? deliveredLine ?? timeline[timeline.length - 1] ?? null;

    const deliveredDate = lastUpdate && /^Delivered\b/i.test(lastUpdate) ? this.parseOrderDate(lastUpdate) : null;

    // Close modal quickly
    await page.keyboard.press('Escape').catch(() => {});
    for (const sel of ["[aria-label='Close']", 'button:has-text("✕")', 'text=✕', 'text=×']) {
      await page.locator(sel).first().click({ timeout: 400 }).catch(() => {});
    }
    await this.recoverFromBlockedPage(orderDetailUrl, 'after closing tracking modal');

    return { trackingLabel, lastUpdate, deliveredDate };
  }

  private sanitizeDeliveryStatus(raw: string): string {
    let s = raw.replace(/\s+/g, ' ').trim();
    s = s.replace(STATUS_TRAILING_JUNK, '').trim();
    // Flipkart uses both "19 Jun" and "Jun 19" / "Jun 19, 2026"
    const datePart =
      '(?:(?:[A-Za-z]{3},?\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]{3,9}(?:\\.?,?\\s*\'?\\d{2,4})?|[A-Za-z]{3,9}\\s+\\d{1,2}(?:,?\\s*\'?\\d{2,4})?)';
    const delivered = s.match(new RegExp(`^(Delivered(?:\\s+on\\s+${datePart})?)`, 'i'));
    if (delivered) return delivered[1].trim().slice(0, 80);
    const cancelled = s.match(new RegExp(`^(Cancelled(?:\\s+on\\s+${datePart})?)`, 'i'));
    if (cancelled) return cancelled[1].trim().slice(0, 80);
    if (/^Cancelled\b/i.test(s)) return 'Cancelled';
    return s.slice(0, 80);
  }

  private extractPinCode(bodyText: string): string | null {
    const labelled = bodyText.match(PINCODE_REGEX);
    if (labelled?.[1]) return labelled[1];
    const tail = bodyText.match(PINCODE_ADDRESS_TAIL_REGEX);
    if (tail?.[1]) return tail[1];
    // City ST 560001 or City - 560001
    const cityPin = bodyText.match(/\b[A-Za-z][A-Za-z\s]{2,40}[\s\-–]+([1-9]\d{5})\b/);
    return cityPin?.[1] ?? null;
  }

  private extractGstNumber(bodyText: string): string | null {
    const labelled = bodyText.match(/(?:GSTIN|GST\s*(?:No|Number|#)?)\s*[:\-]?\s*([0-9A-Z]{15})/i);
    if (labelled?.[1] && GSTIN_REGEX.test(labelled[1])) return labelled[1].toUpperCase();
    const m = bodyText.match(GSTIN_REGEX);
    return m ? m[1].toUpperCase() : null;
  }

  /** Prefer structured address / GST blocks on the detail page over body regex alone. */
  private async extractAddressGstFromDom(): Promise<{ pinCode: string | null; gstNumber: string | null }> {
    const page = this.page!;
    return page
      .evaluate(() => {
        const text = document.body?.innerText ?? '';
        const gst =
          text.match(/(?:GSTIN|GST\s*(?:No|Number|#)?)\s*[:\-]?\s*(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9])/i)?.[1] ??
          text.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9])\b/i)?.[1] ??
          null;

        let pin: string | null = null;
        const addrHeading = Array.from(document.querySelectorAll('div, section, span, p')).find((el) =>
          /^(Delivery\s*Address|Shipping\s*Address|Deliver\s*to|Delivery\s*to)$/i.test((el.textContent ?? '').trim()),
        );
        const addrBlock = addrHeading
          ? ((addrHeading.parentElement?.innerText || addrHeading.nextElementSibling?.textContent || '') as string)
          : '';
        const pinFrom =
          addrBlock.match(/\b([1-9]\d{5})\b/) ||
          text.match(/(?:Pin\s*code|Pincode|PIN)\s*[:\-]?\s*([1-9]\d{5})\b/i) ||
          text.match(/\b([1-9]\d{5})\b(?=\s*(?:Phone|Mobile|Ph\.))/i);
        if (pinFrom) pin = pinFrom[1];

        return { pinCode: pin, gstNumber: gst ? gst.toUpperCase() : null };
      })
      .catch(() => ({ pinCode: null, gstNumber: null }));
  }

  private extractDeliveryOtp(bodyText: string): string | null {
    const labelled = bodyText.match(DELIVERY_OTP_REGEX);
    if (labelled?.[1]) return labelled[1];
    const block = bodyText.match(/Delivery\s*Verification[\s\S]{0,80}?(\d{4,6})/i);
    if (block?.[1]) return block[1];
    return null;
  }

  private cleanProductName(name: string): string {
    let s = name.replace(/\s+/g, ' ').trim();
    // "Color: MulticolorPayment…" — attribute glued to next label
    s = s.replace(/^(Color|Size)\s*:\s*([A-Za-z0-9 /+-]+?)(?=Payment|Seller|Qty|Amount|₹|Deliver|Cancel|$)/i, (_, _k, v) =>
      String(v).trim(),
    );
    s = s.replace(/(Payment|Seller|Qty|Amount|Delivered|Cancelled|GST).*$/i, '').trim();
    if (WEAK_PRODUCT_LINE.test(s) || JUNK_PRODUCT_NAME.test(s) || s.length < 3) return 'Unknown product';
    return s.slice(0, 200);
  }

  private async extractDeliveryStatus(bodyText: string, lastUpdate: string | null): Promise<string> {
    // Cancelled wins over timeline "Delivered" leftovers / Unknown
    if (/\bOrder\s+Cancelled\b|\bCancelled\b/i.test(bodyText) || /\bCancelled\b/i.test(lastUpdate ?? '')) {
      const onDate = bodyText.match(/Cancelled(?:\s+on)?\s*[:\-]?\s*([A-Za-z0-9,'\s]{3,40})/i);
      if (onDate?.[1] && !/GST|Payment|Seller/i.test(onDate[1])) {
        return this.sanitizeDeliveryStatus(`Cancelled on ${onDate[1].trim()}`);
      }
      return 'Cancelled';
    }

    if (lastUpdate) return this.sanitizeDeliveryStatus(lastUpdate);

    const m = bodyText.match(
      /(Delivered(?:\s+on\s+(?:[A-Za-z]{3},?\s+)?\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}(?:\.?,?\s*'?\d{2,4})?)?|Out\s+for\s+delivery|Arriving\s+(?:today|tomorrow)?|Expected\s+by\s+[A-Za-z0-9,'\s]{3,30}|Delivery\s+by\s+[A-Za-z0-9,'\s]{3,30}|Shipped|Packed|Ready\s+for\s+[Dd]ispatch|Returned|Return\s+Requested|Pending|Order\s+Confirmed)/i,
    );
    return m ? this.sanitizeDeliveryStatus(m[1]) : 'Unknown';
  }

  private async saveEntry(account: Account, data: ScrapedOrder): Promise<void> {
    const id = this.buildTrackingEntryId(account.id, data);
    const productName = this.cleanProductName(data.productName || 'Unknown product');
    // Flipkart line items are almost always qty ≥ 1; default when page hides the label
    const quantity = data.quantity != null && data.quantity > 0 ? data.quantity : 1;
    const payload = {
      flipkartOrderId: data.orderId,
      orderItemName: productName || null,
      quantity,
      amount: data.amount,
      paymentMode: data.paymentMode,
      trackingId: data.trackingLabel,
      deliveryStatus: data.deliveryStatus,
      orderPlacedDate: data.orderPlacedDate,
      deliveryDate: data.deliveredDate,
      orderDetailUrl: data.orderDetailUrl,
      pinCode: data.pinCode,
      gstNumber: data.gstNumber,
      deliveryOtp: data.deliveryOtp,
      accountId: account.id,
      ownerId: account.ownerId ?? undefined,
      source: 'Internal' as const,
    };

    const update: Record<string, unknown> = {
      orderDetailUrl: payload.orderDetailUrl,
      flipkartOrderId: payload.flipkartOrderId,
      updatedAt: new Date(),
      quantity: payload.quantity,
    };
    if (payload.orderItemName && !WEAK_PRODUCT_LINE.test(payload.orderItemName) && payload.orderItemName !== 'Unknown product') {
      update.orderItemName = payload.orderItemName;
    }
    if (payload.amount != null) update.amount = payload.amount;
    if (payload.paymentMode != null) update.paymentMode = payload.paymentMode;
    if (payload.trackingId != null && payload.trackingId.trim() !== '') {
      update.trackingId = payload.trackingId.trim();
    }
    if (payload.deliveryStatus && payload.deliveryStatus !== 'Unknown') {
      update.deliveryStatus = payload.deliveryStatus;
    }
    if (payload.orderPlacedDate != null) update.orderPlacedDate = payload.orderPlacedDate;
    if (payload.deliveryDate != null) update.deliveryDate = payload.deliveryDate;
    if (payload.pinCode != null) update.pinCode = payload.pinCode;
    if (payload.gstNumber != null) update.gstNumber = payload.gstNumber;
    if (payload.deliveryOtp != null) update.deliveryOtp = payload.deliveryOtp;

    await prisma.trackingEntry
      .upsert({
        where: { id },
        create: { id, ...payload },
        update,
      })
      .catch(async (err) => {
        console.warn(`[tracking-sync] Upsert failed for ${id}, falling back to create:`, err);
        await prisma.trackingEntry.create({ data: { id, ...payload } }).catch(() => {});
      });
  }

  /**
   * Open the Nth order card on the My Orders list by clicking that card
   * (top → next below → …). Falls back to direct order_details URL if click misses.
   */
  private async openOrderAtListIndex(index: number, row: OrderRow): Promise<boolean> {
    const page = this.page!;

    if (!/\/account\/orders/i.test(page.url())) {
      await this.goToOrdersList();
    }

    const links = page.locator('a[href*="order_details"], a[href*="order_id="]');
    const count = await links.count().catch(() => 0);

    if (index < count) {
      try {
        const target = links.nth(index);
        await target.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {});
        await target.click({ timeout: 8000 });
        await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(400);
        await this.dismissPopups();
        if (this.isOrderDetailPage(page.url())) return true;
        console.warn(
          `[tracking-sync] Clicked list index ${index} but landed on ${page.url()} — falling back to href`,
        );
      } catch (err) {
        console.warn(`[tracking-sync] List click failed at index ${index}:`, err);
      }
    }

    return this.openOrderDetail(row);
  }

  /** After scraping one order, return to My Orders so the next card below can be opened. */
  private async returnToOrdersList(reason: string): Promise<void> {
    const page = this.page!;
    console.log(`[tracking-sync] Returning to My Orders (${reason})`);
    if (this.isOrderDetailPage(page.url())) {
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(400);
      await this.dismissPopups();
      if (/\/account\/orders/i.test(page.url())) {
        await this.recoverFromBlockedPage(ORDERS_LIST_URL, `back navigation (${reason})`);
        return;
      }
    }
    await this.navigateToOrdersList();
  }

  // ─── Main sync loop ─────────────────────────────────────────────────────

  /**
   * Flow:
   *   My Orders list
   *     → open top order → scrape (URL order_id, product, See All Updates / Ekart / last status)
   *     → back to list
   *     → open the order just below → scrape
   *     → back to list → next below …
   *   Stop when the defined period cutoff is hit (7d / 30d / 90d / all) or list ends.
   */
  private async syncOrders(account: Account, cutoff: Date | null): Promise<number> {
    const page = this.page!;
    let scraped = 0;
    const seenLineKeys = new Set<string>();

    await this.goToOrdersList();
    await this.loadMoreOrdersOnList();

    // Snapshot the full list once (item-aware). Re-opening cards uses this index order.
    let rows = await this.collectOrderRows();
    console.log(`[tracking-sync] Will walk ${rows.length} line item(s) (max ${MAX_ORDERS_SAFETY_CAP})`);

    for (let index = 0; index < Math.min(rows.length, MAX_ORDERS_SAFETY_CAP); index++) {
      this.checkCancelled();

      // Always be on the list before opening the next card below
      if (!/\/account\/orders/i.test(page.url())) {
        await this.returnToOrdersList(`before order index ${index}`);
      } else if (index > 0) {
        await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
        await this.dismissPopups();
      }

      // Refresh list snapshot periodically in case Flipkart reordered after navigation
      if (index > 0 && index % 5 === 0) {
        const refreshed = await this.collectOrderRows();
        if (refreshed.length > rows.length) rows = refreshed;
      }

      if (rows.length === 0) {
        console.log('[tracking-sync] No order cards on My Orders — stopping');
        if (scraped === 0) {
          await this.callbacks.onProgress({
            ordersScraped: 0,
            message: 'No order cards found on My Orders — check login / filters',
          });
        }
        break;
      }

      if (index >= rows.length) {
        console.log(`[tracking-sync] Reached end of list (${rows.length} line item(s)) — stopping`);
        break;
      }

      const row = rows[index];
      console.log(
        `[tracking-sync] List → open #${index + 1}/${rows.length}: ${row.lineKey} "${row.text.slice(0, 50)}"`,
      );
      await this.callbacks.onProgress({
        ordersScraped: scraped,
        message: `Opening order line ${index + 1} of ${rows.length} from My Orders…`,
      });

      const opened = await this.openOrderDetail(row);
      if (!opened) {
        console.warn(`[tracking-sync] goto failed for ${row.href} — trying list click`);
        const clicked = await this.openOrderAtListIndex(index, row);
        if (!clicked) {
          console.warn(`[tracking-sync] Could not open list index ${index} (url=${page.url()})`);
          await this.callbacks.onProgress({
            ordersScraped: scraped,
            message: `Skipped order #${index + 1} — did not land on order_details`,
          });
          await this.returnToOrdersList(`after failed open #${index + 1}`);
          continue;
        }
      }

      this.checkCancelled();
      await this.dismissPopups();

      if (await this.recoverFromBlockedPage(ORDERS_LIST_URL, `opening order #${index + 1}`)) {
        await this.callbacks.onProgress({
          ordersScraped: scraped,
          message: `Skipped order #${index + 1} — blocked page`,
        });
        continue;
      }

      const urlIds = this.parseOrderDetailIds(page.url());
      const orderId = urlIds.orderId ?? row.orderId ?? this.extractOrderId(await page.locator('body').innerText().catch(() => ''));
      const itemId = urlIds.itemId ?? row.itemId;
      const unitId = urlIds.unitId ?? row.unitId;
      const lineKey = urlIds.orderId
        ? [orderId, itemId, unitId].filter(Boolean).join('|')
        : row.lineKey;

      if (!orderId) {
        console.warn(`[tracking-sync] No order_id in URL (url=${page.url()})`);
        await this.callbacks.onProgress({
          ordersScraped: scraped,
          message: `Skipped order #${index + 1} — order_id missing from URL`,
        });
        await this.returnToOrdersList(`after missing order_id #${index + 1}`);
        continue;
      }

      if (seenLineKeys.has(lineKey)) {
        console.log(`[tracking-sync] Already scraped line ${lineKey} — back to list for next card`);
        await this.returnToOrdersList(`duplicate ${lineKey}`);
        continue;
      }

      const detailBody = await page.locator('body').innerText().catch(() => '');
      const orderPlacedDate = await this.extractOrderPlacedDate(detailBody);

      // Period gate: past 1 week / 1 month / etc.
      if (cutoff && orderPlacedDate && orderPlacedDate < cutoff) {
        console.log(
          `[tracking-sync] Order ${orderId} dated ${orderPlacedDate.toDateString()} is before period cutoff — stopping`,
        );
        await this.callbacks.onProgress({
          ordersScraped: scraped,
          currentOrderId: orderId,
          message: `Stopped at ${orderId} — older than selected period`,
        });
        await this.returnToOrdersList('period cutoff reached');
        break;
      }

      const productName = await this.extractProductName(row.text);
      const quantity = this.extractQuantity(detailBody) ?? 1;
      const amount = this.extractAmount(detailBody);
      const paymentMode = this.extractPaymentMode(detailBody);
      const fromDom = await this.extractAddressGstFromDom();
      const pinCode = fromDom.pinCode ?? this.extractPinCode(detailBody);
      const gstNumber = fromDom.gstNumber ?? this.extractGstNumber(detailBody);
      const deliveryOtp = this.extractDeliveryOtp(detailBody);
      const orderDetailUrl = page.url();

      // Cancelled orders: no courier/AWB — skip "See All Updates" and mark status immediately
      const earlyCancelled = /\bOrder\s+Cancelled\b|\bCancelled\b/i.test(detailBody);
      let trackingLabel: string | null = null;
      let lastUpdate: string | null = null;
      let modalDelivered: Date | null = null;
      let bodyAfterModal = detailBody;
      let fromDomAfter = fromDom;

      if (earlyCancelled) {
        lastUpdate = 'Cancelled';
        console.log(`[tracking-sync] ${orderId} is Cancelled — skipping tracking modal`);
      } else {
        const updates = await this.extractTrackingUpdates(orderDetailUrl);
        trackingLabel = updates.trackingLabel;
        lastUpdate = updates.lastUpdate;
        modalDelivered = updates.deliveredDate;
        bodyAfterModal = await page.locator('body').innerText().catch(() => detailBody);
        fromDomAfter = await this.extractAddressGstFromDom();
        if (!trackingLabel) {
          trackingLabel = this.parseTrackingLabel(detailBody) ?? this.parseTrackingLabel(bodyAfterModal);
        }
      }

      const deliveredDate = modalDelivered ?? this.extractDeliveredDate(bodyAfterModal);
      const deliveryStatus = await this.extractDeliveryStatus(bodyAfterModal, lastUpdate);
      const isCancelled = /cancelled/i.test(deliveryStatus);
      const finalTracking = isCancelled ? null : trackingLabel;

      await this.saveEntry(account, {
        orderId,
        itemId,
        unitId,
        lineKey,
        productName,
        quantity,
        amount,
        paymentMode,
        trackingLabel: finalTracking,
        deliveryStatus,
        orderPlacedDate,
        deliveredDate: isCancelled ? null : deliveredDate,
        orderDetailUrl,
        pinCode: pinCode ?? fromDomAfter.pinCode ?? this.extractPinCode(bodyAfterModal),
        gstNumber: gstNumber ?? fromDomAfter.gstNumber ?? this.extractGstNumber(bodyAfterModal),
        deliveryOtp: isCancelled ? null : deliveryOtp ?? this.extractDeliveryOtp(bodyAfterModal),
      });
      seenLineKeys.add(lineKey);
      scraped++;

      const details = [
        productName.slice(0, 50),
        `qty ${quantity}`,
        amount ? `₹${amount}` : null,
        pinCode ? `PIN ${pinCode}` : null,
        isCancelled ? 'Cancelled (no tracking)' : finalTracking ?? 'no tracking id',
        lastUpdate ?? deliveryStatus,
      ]
        .filter(Boolean)
        .join(' — ');
      const msg = `${orderId} — ${details}`;
      console.log(`[tracking-sync] Saved: ${msg} [idLine=${lineKey}]`);
      await this.callbacks.onProgress({ ordersScraped: scraped, currentOrderId: orderId, message: msg });

      // Back to My Orders → next loop opens the card just below
      await this.returnToOrdersList(`after saving ${lineKey}; next is index ${index + 1}`);
    }

    return scraped;
  }

  /** Full workflow: login → Orders list → walk orders → save TrackingEntry rows. */
  async run(account: Account, period: TrackingSyncPeriod, syncRunId?: string): Promise<{ scraped: number }> {
    try {
      await this.login(account, syncRunId ?? 'inline');
      await this.callbacks.onStatusChange('Running', { step: 'orders_list' });

      const cutoff = this.computeCutoff(period);
      const scraped = await this.syncOrders(account, cutoff);

      await this.callbacks.onStatusChange('Success', { ordersScraped: scraped });
      await this.callbacks.onNotification(
        'tracking_sync',
        'Tracking sync complete',
        `Scraped ${scraped} order(s) for ${account.email}`,
      );
      return { scraped };
    } catch (error) {
      if (error instanceof TrackingSyncCancelledError) {
        console.log('[tracking-sync] Cancelled by user');
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unknown error';
      await this.callbacks.onStatusChange('Failed', { error: message });
      throw error;
    }
  }
}
