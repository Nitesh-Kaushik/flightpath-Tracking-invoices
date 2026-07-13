/**
 * =============================================================================
 * FILE: account-balance-scraper.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Scrapes SuperCoin count + Flipkart wallet ₹ from logged-in session.
 * CALLED BY: worker.ts supercoin-refresh queue (NOT directly from UI).
 *
 * REQUIRES: Account.storageState from flipkart-account-login.ts first.
 *           Without it, fetchBalances() throws — user must login on Accounts tab.
 *
 * FLOW:
 *   SuperCoins tab → Refresh → POST /api/accounts/refresh-balances
 *   → enqueueSupercoinRefresh → worker → fetchBalances() → updates DB columns
 *
 * FlipkartSuperCoinScraper is a backward-compatible alias for the class name.
 * =============================================================================
 */
import type { Browser, BrowserContext, BrowserContextOptions, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Account } from '@flipkart/database';
import { prisma } from '@flipkart/database';
import { otpSessionManager } from './otp-session-manager';
import { withRetry } from './retry';

chromium.use(StealthPlugin());

const SUPERCOIN_URLS = [
  'https://www.flipkart.com/plus/coins',
  'https://www.flipkart.com/account/rewards',
  'https://www.flipkart.com/supercoin',
];

const WALLET_URLS = [
  'https://www.flipkart.com/account/wallet',
  'https://www.flipkart.com/payment/wallet',
  'https://www.flipkart.com/account/payment',
];

export interface AccountBalances {
  superCoinBalance: number;
  walletBalance: number;
}

/**
 * Scrapes SuperCoin + wallet balance using the Playwright session saved from
 * Flipkart Accounts tab login (storageState). Falls back to OTP login only if needed.
 */
export class FlipkartAccountBalanceScraper {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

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

  async fetchBalances(account: Account): Promise<AccountBalances> {
    if (!account.storageState) {
      throw new Error(
        'No saved session — log in via Flipkart Accounts tab first, then refresh balances',
      );
    }

    return withRetry(
      async () => {
        try {
          await this.launch(account.proxyUrl, account.storageState as BrowserContextOptions['storageState']);

          const page = this.page!;
          await page.goto(account.url || 'https://www.flipkart.com', { waitUntil: 'domcontentloaded' });

          if (!(await this.isLoggedIn(page))) {
            if (account.manualOtp) {
              throw new Error('Session expired — re-login manually via Flipkart Accounts tab');
            }
            await this.loginWithOtp(account);
          }

          const superCoinBalance = await this.scrapeSuperCoins(page);
          const walletBalance = await this.scrapeWallet(page);

          await this.saveSession(account.id);

          return { superCoinBalance, walletBalance };
        } finally {
          await this.context?.close().catch(() => {});
          await this.browser?.close().catch(() => {});
          this.context = null;
          this.browser = null;
          this.page = null;
        }
      },
      { maxAttempts: 3, label: account.email },
    );
  }

  /** @deprecated Use fetchBalances — kept for worker compatibility */
  async fetchBalance(account: Account): Promise<number> {
    const { superCoinBalance } = await this.fetchBalances(account);
    return superCoinBalance;
  }

  private async scrapeSuperCoins(page: Page): Promise<number> {
    for (const url of SUPERCOIN_URLS) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);
      const body = await page.locator('body').innerText();
      const balance = this.parseSuperCoins(body);
      if (balance != null) return balance;
    }
    return 0;
  }

  private async scrapeWallet(page: Page): Promise<number> {
    for (const url of WALLET_URLS) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);
      const body = await page.locator('body').innerText();
      const balance = this.parseWallet(body);
      if (balance != null) return balance;
    }
    return 0;
  }

  private parseSuperCoins(text: string): number | null {
    const patterns = [
      /super\s*coins?\s*[:\-]?\s*([\d,]+)/i,
      /([\d,]+)\s*super\s*coins?/i,
      /coin\s*balance\s*[:\-]?\s*([\d,]+)/i,
      /available\s*[:\-]?\s*([\d,]+)\s*coins?/i,
    ];
    return this.parseFirstNumber(text, patterns);
  }

  private parseWallet(text: string): number | null {
    const patterns = [
      /wallet\s*balance\s*[:\-]?\s*₹?\s*([\d,]+(?:\.\d{1,2})?)/i,
      /flipkart\s*wallet\s*[:\-]?\s*₹?\s*([\d,]+(?:\.\d{1,2})?)/i,
      /available\s*balance\s*[:\-]?\s*₹?\s*([\d,]+(?:\.\d{1,2})?)/i,
      /₹\s*([\d,]+(?:\.\d{1,2})?)\s*(?:in\s*wallet|wallet)/i,
    ];
    return this.parseFirstNumber(text, patterns, true);
  }

  private parseFirstNumber(text: string, patterns: RegExp[], allowDecimal = false): number | null {
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const raw = m[1].replace(/,/g, '');
        const n = allowDecimal ? Math.round(parseFloat(raw)) : parseInt(raw, 10);
        if (!Number.isNaN(n)) return n;
      }
    }
    return null;
  }

  private async isLoggedIn(page: Page): Promise<boolean> {
    try {
      if (await page.locator('text=My Account').first().isVisible({ timeout: 3000 })) return true;
    } catch {
      /* continue */
    }
    try {
      if (await page.locator('text=Logout').first().isVisible({ timeout: 2000 })) return true;
    } catch {
      /* continue */
    }
    return false;
  }

  private async launch(
    proxyUrl: string | null | undefined,
    storageState: BrowserContextOptions['storageState'],
  ): Promise<void> {
    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== 'false',
      executablePath: this.getChromePath(),
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    const contextOptions: Parameters<Browser['newContext']>[0] = {
      viewport: { width: 1366, height: 768 },
      storageState,
    };
    if (proxyUrl) contextOptions.proxy = { server: proxyUrl };
    this.context = await this.browser.newContext(contextOptions);
    this.page = await this.context.newPage();
  }

  private async loginWithOtp(account: Account): Promise<void> {
    const page = this.page!;
    await page.click('text=Login').catch(() => page.goto('https://www.flipkart.com/account/login'));
    const emailInput =
      "xpath=//input[following-sibling::label[contains(., 'Email') or contains(., 'Mobile')]]";
    await page.waitForSelector(emailInput, { timeout: 15000 });
    await page.fill(emailInput, account.email);
    await page.click("xpath=//button[normalize-space()='Request OTP']");

    const sessionId = await otpSessionManager.createSession(account.email, null);
    otpSessionManager.startAutoOtpPolls(sessionId, account);
    let otp: string;
    try {
      otp = await otpSessionManager.waitForOtp(sessionId);
    } finally {
      otpSessionManager.stopAllPolls(sessionId);
    }

    const otpInputs = page.locator("xpath=//input[@maxlength='1']");
    const count = await otpInputs.count();
    if (count >= 6) {
      for (let i = 0; i < 6; i++) {
        await otpInputs.nth(i).fill(otp[i]);
      }
    } else {
      await page.fill("input[type='tel'], input[autocomplete='one-time-code']", otp);
    }
    await page.click("xpath=//button[normalize-space()='Verify']");
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  }

  private async saveSession(accountId: string): Promise<void> {
    if (!this.context) return;
    const state = await this.context.storageState();
    await prisma.account.update({
      where: { id: accountId },
      data: { storageState: state as object, lastLoginAt: new Date(), status: 'Active' },
    });
  }
}

/** Backward-compatible alias used by checkout worker */
export { FlipkartAccountBalanceScraper as FlipkartSuperCoinScraper };
