/**
 * =============================================================================
 * FILE: flipkart-tracking-sync.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: "Run" workflow for the Tracking tab — logs into one Flipkart account
 *       (email + OTP, same manual-OTP pattern as checkout bot: type in the
 *       visible Chrome window OR submit via the app UI), then walks the
 *       "My Orders" list from the top, opening each order, extracting:
 *         - Flipkart order ID  (OD + 18 chars, from the order detail URL)
 *         - Product / item name
 *         - Courier tracking line from "See All Updates"
 *           (e.g. "Ekart Logistics - FMPP4117670199")
 *       ...saving each as a TrackingEntry, until an order is older than the
 *       requested period (7d / 30d / 90d / all) or the list is exhausted.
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
  text: string;
}

interface ScrapedOrder {
  orderId: string;
  productName: string;
  quantity: number | null;
  amount: number | null;
  paymentMode: string | null;
  trackingLabel: string | null;
  deliveryStatus: string;
  orderPlacedDate: Date | null;
  deliveredDate: Date | null;
  orderDetailUrl: string;
}

/** Flipkart order IDs are "OD" + 18 alphanumeric chars = 20 chars total. */
const ORDER_ID_REGEX = /\bOD[A-Z0-9]{18}\b/;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const COURIER_REGEX =
  /([A-Za-z][A-Za-z\s]{2,30}(?:Logistics|Courier|Express|Xpressbees|Delhivery|Ecom Express|Bluedart|Blue Dart|DTDC|Shadowfax|Shreemaruti))\s*[-–]\s*([A-Z0-9]{6,25})/;

const QUANTITY_REGEX = /Qty\s*[:\-]?\s*(\d+)|Quantity\s*[:\-]?\s*(\d+)/i;
const AMOUNT_REGEX = /(?:Order Total|Total Amount|Amount Paid|Price)\s*[:\-]?\s*₹\s*([\d,]+(?:\.\d+)?)/i;
const PAYMENT_MODE_REGEX = /(Cash on Delivery|COD|Prepaid|Credit Card|Debit Card|UPI|Net ?Banking|Wallet)/i;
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

  private getChromePath(): string | undefined {
    const env = process.env.CHROME_EXECUTABLE_PATH;
    if (env) return env;
    const candidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium-browser',
    ];
    const fs = require('node:fs');
    return candidates.find((p) => {
      try {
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
      viewport: { width: 1366, height: 768 },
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
    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== 'false',
      executablePath: this.getChromePath(),
      args: ['--disable-blink-features=AutomationControlled', '--no-sandbox', '--disable-dev-shm-usage'],
    });
    this.context = await this.browser.newContext(this.buildContextOptions(proxyUrl));
    await this.suppressGeolocationPrompt();
    this.page = await this.context.newPage();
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
    return /helpcentre|\/help\/|full-image|seller\.flipkart|customercare|\/travel\/|flights|bus-tickets|insurance|\/rewards\/games|flipkart\.com\/[a-z-]*hotel/i.test(
      url,
    );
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
          if (await this.isAwaitingOtp()) return;
          if (await this.verifyLoggedInViaAccountPage()) {
            console.log('[tracking-sync] Manual OTP login verified via account page');
            finish(null);
          }
        } catch {
          /* page may be navigating */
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
    const m = text.match(/(\d{1,2})\s+([A-Za-z]{3,9})[a-z]*\.?,?\s+(\d{4})/);
    if (!m) return null;
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (month < 0) return null;
    const d = new Date(Number(m[3]), month, Number(m[1]));
    return Number.isNaN(d.getTime()) ? null : d;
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
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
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
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await this.dismissPopups();
    await this.recoverFromBlockedPage(ORDERS_LIST_URL, 'while on orders list');
  }

  /** Collect distinct order row link texts, top to bottom, as shown in the list. */
  private async collectOrderRows(): Promise<OrderRow[]> {
    const page = this.page!;
    return page.evaluate(() => {
      const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
      const anchors = [...document.querySelectorAll('a')].filter((a) => {
        const t = norm(a.textContent ?? '');
        const href = a.getAttribute('href') ?? '';
        if (t.length < 5 || t.length > 140) return false;
        if (/^(orders?|home|login|track order|help|logout|my account)$/i.test(t)) return false;
        return /\/p\/|order|track/i.test(href);
      });

      const seen = new Set<string>();
      const rows: { text: string }[] = [];
      for (const a of anchors) {
        const t = norm(a.textContent ?? '');
        if (seen.has(t)) continue;
        seen.add(t);
        rows.push({ text: t });
      }
      return rows;
    });
  }

  private async clickOrderRowByText(text: string): Promise<boolean> {
    const page = this.page!;
    try {
      await page.getByRole('link', { name: text, exact: false }).first().click({ timeout: 8000 });
      return true;
    } catch {
      /* fall through */
    }
    try {
      const safe = text.slice(0, 40).replace(/"/g, '');
      await page.locator(`a:has-text("${safe}")`).first().click({ timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  }

  private extractOrderId(source: string): string | null {
    const m = source.match(ORDER_ID_REGEX);
    return m ? m[0] : null;
  }

  private async extractProductName(fallback: string): Promise<string> {
    const page = this.page!;
    for (const sel of [
      'h1',
      "xpath=//*[contains(@class,'title' ) and string-length(normalize-space())>5]",
    ]) {
      try {
        const t = (await page.locator(sel).first().innerText({ timeout: 2000 })).trim();
        if (t.length > 3) return t.slice(0, 200);
      } catch {
        /* next */
      }
    }
    return fallback.slice(0, 200);
  }

  private async extractOrderPlacedDate(bodyText: string): Promise<Date | null> {
    const labelled = bodyText.match(/Order(?:ed)?\s*(?:placed|on)?\s*[:\-]?\s*(\d{1,2}\s+[A-Za-z]{3,9}[a-z]*,?\s+\d{4})/i);
    if (labelled) return this.parseOrderDate(labelled[1]);
    return this.parseOrderDate(bodyText.slice(0, 3000));
  }

  private extractDeliveredDate(bodyText: string): Date | null {
    const m = bodyText.match(/Delivered\s*(?:on)?\s*[:\-]?\s*(\d{1,2}\s+[A-Za-z]{3,9}[a-z]*,?\s+\d{4})/i);
    return m ? this.parseOrderDate(m[1]) : null;
  }

  private extractQuantity(bodyText: string): number | null {
    const m = bodyText.match(QUANTITY_REGEX);
    const raw = m?.[1] ?? m?.[2];
    return raw ? parseInt(raw, 10) : null;
  }

  private extractAmount(bodyText: string): number | null {
    const m = bodyText.match(AMOUNT_REGEX);
    if (m) return parseFloat(m[1].replace(/,/g, ''));
    const anyPrice = [...bodyText.matchAll(/₹\s*([\d,]+(?:\.\d+)?)/g)]
      .map((mm) => parseFloat(mm[1].replace(/,/g, '')))
      .filter((n) => n > 0 && n < 10_000_000);
    return anyPrice.length ? Math.max(...anyPrice) : null;
  }

  private extractPaymentMode(bodyText: string): string | null {
    const m = bodyText.match(PAYMENT_MODE_REGEX);
    return m ? m[1] : null;
  }

  private async extractTrackingLabel(orderDetailUrl: string): Promise<string | null> {
    const page = this.page!;
    for (const sel of ['text=See All Updates', 'text=See all updates', 'text=View all updates', 'text=Track Order']) {
      const loc = page.locator(sel).first();
      if (await loc.isVisible({ timeout: 2000 }).catch(() => false)) {
        await loc.click({ timeout: 4000 }).catch(() => {});
        await page.waitForTimeout(900);
        break;
      }
    }

    await this.recoverFromBlockedPage(orderDetailUrl, 'after clicking See All Updates');

    const body = await page.locator('body').innerText().catch(() => '');
    const m = body.match(COURIER_REGEX);
    const label = m ? `${m[1].trim()} - ${m[2].trim()}` : null;

    for (const sel of ['text=✕', 'text=×', "[aria-label='Close']", 'button:has-text("✕")']) {
      await page.locator(sel).first().click({ timeout: 900 }).catch(() => {});
    }
    await page.keyboard.press('Escape').catch(() => {});
    await this.recoverFromBlockedPage(orderDetailUrl, 'after closing tracking modal');
    return label;
  }

  private async extractDeliveryStatus(): Promise<string> {
    const page = this.page!;
    const body = await page.locator('body').innerText().catch(() => '');
    const m = body.match(/(Delivered|Out for delivery|Shipped|Cancelled|Returned|Return Requested|Pending|Order Confirmed)/i);
    return m ? m[1] : 'Unknown';
  }

  private async saveEntry(account: Account, data: ScrapedOrder): Promise<void> {
    const id = `${account.id}-${data.orderId}`;
    const payload = {
      flipkartOrderId: data.orderId,
      orderItemName: data.productName || null,
      quantity: data.quantity,
      amount: data.amount,
      paymentMode: data.paymentMode,
      trackingId: data.trackingLabel,
      deliveryStatus: data.deliveryStatus,
      orderPlacedDate: data.orderPlacedDate,
      deliveryDate: data.deliveredDate,
      orderDetailUrl: data.orderDetailUrl,
      accountId: account.id,
      ownerId: account.ownerId ?? undefined,
      source: 'Internal' as const,
    };

    await prisma.trackingEntry
      .upsert({
        where: { id },
        create: { id, ...payload },
        update: {
          orderItemName: payload.orderItemName,
          quantity: payload.quantity,
          amount: payload.amount,
          paymentMode: payload.paymentMode,
          trackingId: payload.trackingId,
          deliveryStatus: payload.deliveryStatus,
          orderPlacedDate: payload.orderPlacedDate,
          deliveryDate: payload.deliveryDate,
          orderDetailUrl: payload.orderDetailUrl,
          updatedAt: new Date(),
        },
      })
      .catch(async (err) => {
        console.warn(`[tracking-sync] Upsert failed for ${id}, falling back to create:`, err);
        await prisma.trackingEntry.create({ data: { id, ...payload } }).catch(() => {});
      });
  }

  // ─── Main sync loop ─────────────────────────────────────────────────────

  private async syncOrders(account: Account, cutoff: Date | null): Promise<number> {
    const page = this.page!;
    let scraped = 0;

    await this.goToOrdersList();

    for (let index = 0; index < MAX_ORDERS_SAFETY_CAP; index++) {
      this.checkCancelled();
      if (index > 0) {
        await this.goToOrdersList();
      }

      const rows = await this.collectOrderRows();
      if (index >= rows.length) {
        console.log(`[tracking-sync] No more orders (found ${rows.length} total) — stopping`);
        break;
      }

      const row = rows[index];
      console.log(`[tracking-sync] Opening order ${index + 1}/${rows.length}: "${row.text.slice(0, 60)}"`);

      const clicked = await this.clickOrderRowByText(row.text);
      if (!clicked) {
        console.warn(`[tracking-sync] Could not click order row "${row.text.slice(0, 40)}" — skipping`);
        await this.callbacks.onProgress({
          ordersScraped: scraped,
          message: `Skipped "${row.text.slice(0, 40)}" — could not open order`,
        });
        continue;
      }

      await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(1200);
      this.checkCancelled();
      await this.dismissPopups();

      if (await this.recoverFromBlockedPage(ORDERS_LIST_URL, `opening order "${row.text.slice(0, 30)}"`)) {
        console.warn(`[tracking-sync] Order row "${row.text.slice(0, 40)}" led to Help Centre — skipping`);
        await this.callbacks.onProgress({
          ordersScraped: scraped,
          message: `Skipped "${row.text.slice(0, 40)}" — click landed on Help Centre, not the order`,
        });
        continue;
      }

      const orderId =
        this.extractOrderId(page.url()) ?? this.extractOrderId(await page.locator('body').innerText().catch(() => ''));

      if (!orderId) {
        console.warn(`[tracking-sync] No 20-char order ID found for "${row.text.slice(0, 40)}" (url=${page.url()})`);
        await this.callbacks.onProgress({
          ordersScraped: scraped,
          message: `Skipped "${row.text.slice(0, 40)}" — order ID not found on page`,
        });
        continue;
      }

      const detailBody = await page.locator('body').innerText().catch(() => '');
      const orderPlacedDate = await this.extractOrderPlacedDate(detailBody);
      if (cutoff && orderPlacedDate && orderPlacedDate < cutoff) {
        console.log(
          `[tracking-sync] Order ${orderId} dated ${orderPlacedDate.toDateString()} is before cutoff — stopping`,
        );
        break;
      }

      const productName = await this.extractProductName(row.text);
      const quantity = this.extractQuantity(detailBody);
      const amount = this.extractAmount(detailBody);
      const paymentMode = this.extractPaymentMode(detailBody);
      const orderDetailUrl = page.url();
      const trackingLabel = await this.extractTrackingLabel(orderDetailUrl);
      const deliveredDate = this.extractDeliveredDate(detailBody);
      const deliveryStatus = await this.extractDeliveryStatus();

      await this.saveEntry(account, {
        orderId,
        productName,
        quantity,
        amount,
        paymentMode,
        trackingLabel,
        deliveryStatus,
        orderPlacedDate,
        deliveredDate,
        orderDetailUrl,
      });
      scraped++;

      const details = [
        productName.slice(0, 40),
        quantity ? `qty ${quantity}` : null,
        amount ? `₹${amount}` : null,
        trackingLabel ?? 'tracking info not found on page',
      ]
        .filter(Boolean)
        .join(' — ');
      const msg = `${orderId} — ${details}`;
      console.log(`[tracking-sync] Saved: ${msg}`);
      await this.callbacks.onProgress({ ordersScraped: scraped, currentOrderId: orderId, message: msg });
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
