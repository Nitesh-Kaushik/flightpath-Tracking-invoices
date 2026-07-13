import type { Browser, BrowserContext, BrowserContextOptions, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Account } from '@flipkart/database';
import { prisma } from '@flipkart/database';
import { otpSessionManager } from './otp-session-manager';

chromium.use(StealthPlugin());

const SUPERCOIN_URLS = [
  'https://www.flipkart.com/plus/coins',
  'https://www.flipkart.com/account/rewards',
  'https://www.flipkart.com/supercoin',
];

/**
 * Logs into Flipkart (OTP flow) and scrapes SuperCoin balance from rewards pages.
 */
export class FlipkartSuperCoinScraper {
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

  async fetchBalance(account: Account): Promise<number> {
    try {
      await this.launch(account.proxyUrl);
      if (account.storageState) {
        await this.context!.close();
        this.context = await this.browser!.newContext({
          storageState: account.storageState as BrowserContextOptions['storageState'],
        });
        this.page = await this.context.newPage();
      }

      const page = this.page!;
      await page.goto(account.url || 'https://www.flipkart.com', { waitUntil: 'domcontentloaded' });

      const loggedIn = await page.locator('text=My Account').first().isVisible({ timeout: 3000 }).catch(() => false);
      if (!loggedIn) {
        await this.loginWithOtp(account);
      }

      for (const url of SUPERCOIN_URLS) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        const body = await page.locator('body').innerText();
        const balance = this.parseBalance(body);
        if (balance != null) {
          await this.saveSession(account.id);
          return balance;
        }
      }

      throw new Error('SuperCoin balance not found on rewards pages');
    } finally {
      await this.context?.close().catch(() => {});
      await this.browser?.close().catch(() => {});
    }
  }

  private parseBalance(text: string): number | null {
    const patterns = [
      /super\s*coins?\s*[:\-]?\s*([\d,]+)/i,
      /([\d,]+)\s*super\s*coins?/i,
      /coin\s*balance\s*[:\-]?\s*([\d,]+)/i,
      /available\s*[:\-]?\s*([\d,]+)\s*coins?/i,
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const n = parseInt(m[1].replace(/,/g, ''), 10);
        if (!Number.isNaN(n)) return n;
      }
    }
    return null;
  }

  private async launch(proxyUrl?: string | null): Promise<void> {
    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== 'false',
      executablePath: this.getChromePath(),
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    const contextOptions: Parameters<Browser['newContext']>[0] = {
      viewport: { width: 1366, height: 768 },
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

    const sessionId = await otpSessionManager.createSession(account.email);
    otpSessionManager.startPlatformPoll(sessionId, account.email, account.otpKey);
    let otp: string;
    try {
      otp = await otpSessionManager.waitForOtp(sessionId);
    } finally {
      otpSessionManager.stopPlatformPoll(sessionId);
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
