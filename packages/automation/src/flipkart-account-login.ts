/**
 * =============================================================================
 * FILE: flipkart-account-login.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Playwright automation for Flipkart Accounts tab "Login" buttons.
 * CALLED BY: accounts.service.loginAccounts() → POST /api/accounts/login
 *
 * HOW IT WORKS:
 *   1. Each account gets isolated Chrome profile in %TEMP%/flipkart-login-profiles/<id>
 *   2. Opens Flipkart, enters email/password, waits for OTP (APK or manual)
 *   3. On success saves storageState JSON to Account row in Postgres
 *   4. That session is reused by account-balance-scraper.ts and checkout bot
 *
 * LIMITS:
 *   MAX_BATCH_SIZE = 30     (parallel logins per request)
 *   MAX_LOGIN_ATTEMPTS = 3    (retries per account on failure)
 *
 * TEAM FAQ:
 *   Q: Login opens browser but hangs?
 *   A: Check OTP APK / manual_otp flag / captcha in Chrome window on API server.
 *
 *   Q: Where is Chrome path set?
 *   A: CHROME_EXECUTABLE_PATH env or auto-detect Windows/Linux paths below.
 * =============================================================================
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BrowserContext, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Account } from '@flipkart/database';
import { prisma } from '@flipkart/database';
import { otpSessionManager } from './otp-session-manager';

chromium.use(StealthPlugin());

/** Per-account retry limit (matches team requirement: 2–3 attempts, not more). */
const MAX_LOGIN_ATTEMPTS = 3;
/** UI pagination and API LoginAccountsSchema both enforce 30 per batch. */
const MAX_BATCH_SIZE = 30;

const CAPTCHA_SELECTORS = [
  'iframe[src*="recaptcha"]',
  'iframe[src*="hcaptcha"]',
  '#captcha',
  '[class*="captcha"]',
  'text=Verify you are human',
];

export interface AccountLoginResult {
  accountId: string;
  email: string;
  success: boolean;
  error?: string;
  attempts?: number;
}

function getChromePath(): string | undefined {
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
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

/** Isolated temp Chrome profile per account — enables parallel multi-session login. */
function profileDirFor(accountId: string): string {
  const dir = path.join(os.tmpdir(), 'flipkart-login-profiles', accountId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function randomDelay(page: Page, minMs = 50, maxMs = 2000): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  await page.waitForTimeout(ms);
}

async function humanType(page: Page, selector: string, text: string): Promise<void> {
  await page.click(selector);
  await randomDelay(page);
  for (const char of text) {
    await page.keyboard.type(char, { delay: Math.random() * 120 + 40 });
  }
}

async function detectCaptcha(page: Page): Promise<boolean> {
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

async function isLoggedIn(page: Page): Promise<boolean> {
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

async function saveSession(context: BrowserContext, accountId: string): Promise<void> {
  const state = await context.storageState();
  await prisma.account.update({
    where: { id: accountId },
    data: { storageState: state as object, lastLoginAt: new Date(), status: 'Active' },
  });
}

async function runOtpLogin(page: Page, account: Account): Promise<void> {
  await page.goto(account.url || 'https://www.flipkart.com', { waitUntil: 'domcontentloaded' });
  await randomDelay(page);

  if (await detectCaptcha(page)) {
    throw new Error('Captcha detected — complete manually in the browser window');
  }

  await page.click('text=Login').catch(() => page.goto('https://www.flipkart.com/account/login'));
  await randomDelay(page);

  const emailInput =
    "xpath=//input[following-sibling::label[contains(., 'Email') or contains(., 'Mobile')]]";
  await page.waitForSelector(emailInput, { timeout: 15000 });
  await humanType(page, emailInput, account.email);
  await randomDelay(page, 300, 800);
  await page.click("xpath=//button[normalize-space()='Request OTP']");

  const sessionId = await otpSessionManager.createSession(account.email, null);
  otpSessionManager.startAutoOtpPolls(sessionId, account);
  let otp: string;
  try {
    otp = await otpSessionManager.waitForOtp(sessionId);
  } finally {
    otpSessionManager.stopAllPolls(sessionId);
  }

  await page.bringToFront();
  const otpInputs = page.locator("xpath=//input[@maxlength='1']");
  const count = await otpInputs.count();
  if (count >= 6) {
    for (let i = 0; i < 6; i++) {
      await otpInputs.nth(i).fill(otp[i]);
      await randomDelay(page, 80, 200);
    }
  } else {
    await humanType(page, "input[type='tel'], input[autocomplete='one-time-code']", otp);
  }

  await randomDelay(page);
  await page.click("xpath=//button[normalize-space()='Verify']");
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});

  if (await detectCaptcha(page)) {
    throw new Error('Captcha after OTP — complete manually in the browser window');
  }
}

async function performLoginAttempt(account: Account): Promise<void> {
  const headless = process.env.HEADLESS === 'true';
  const executablePath = getChromePath();
  const userDataDir = profileDirFor(account.id);
  let context: BrowserContext | null = null;

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      headless,
      executablePath,
      viewport: { width: 1366, height: 768 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      ...(account.proxyUrl ? { proxy: { server: account.proxyUrl } } : {}),
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(account.url || 'https://www.flipkart.com', { waitUntil: 'domcontentloaded' });

    if (!(await isLoggedIn(page))) {
      if (account.manualOtp) {
        throw new Error('Manual OTP account — complete login in the opened browser window');
      }
      await runOtpLogin(page, account);
    }

    if (!(await isLoggedIn(page))) {
      throw new Error('Login verification failed — account may still be logged out');
    }

    await saveSession(context, account.id);

    // Keep browser open for interactive multi-session when not headless.
    if (headless) {
      await context.close().catch(() => {});
      context = null;
    }
  } catch (err) {
    if (context) {
      await context.close().catch(() => {});
    }
    throw err;
  }
}

/**
 * Log in one Flipkart account using an isolated temp browser profile (multi-session safe).
 * Retries up to 3 times on failure.
 */
export async function loginFlipkartAccount(account: Account): Promise<AccountLoginResult> {
  let attempts = 0;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_LOGIN_ATTEMPTS; attempt++) {
    attempts = attempt;
    try {
      await performLoginAttempt(account);
      return { accountId: account.id, email: account.email, success: true, attempts };
    } catch (err) {
      lastError = err;
      if (attempt < MAX_LOGIN_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }

  const message =
    lastError instanceof Error
      ? `${lastError.message} [failed after ${MAX_LOGIN_ATTEMPTS} attempts]`
      : `Login failed after ${MAX_LOGIN_ATTEMPTS} attempts`;

  await prisma.account
    .update({
      where: { id: account.id },
      data: { status: 'Failed' },
    })
    .catch(() => {});

  return { accountId: account.id, email: account.email, success: false, error: message, attempts };
}

/** Login up to 30 accounts in parallel (separate temp profile per account). */
export async function loginFlipkartAccounts(accounts: Account[]): Promise<AccountLoginResult[]> {
  const batch = accounts.slice(0, MAX_BATCH_SIZE);
  const results = await Promise.allSettled(batch.map((a) => loginFlipkartAccount(a)));
  return results.map((r, i) => {
    if (r.status === 'fulfilled') return r.value;
    return {
      accountId: batch[i].id,
      email: batch[i].email,
      success: false,
      error: r.reason instanceof Error ? r.reason.message : String(r.reason),
    };
  });
}
