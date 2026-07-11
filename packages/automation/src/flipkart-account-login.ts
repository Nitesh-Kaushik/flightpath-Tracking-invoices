/**
 * =============================================================================
 * FILE: flipkart-account-login.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Playwright login for Flipkart Accounts tab (Ritik PR #31 design).
 * CALLED BY: automation-runner.ts → runAutomation(LOGIN | ADD_GIFT_CARD)
 *            (API: POST /api/accounts/login starts this in the background)
 *
 * HOW IT WORKS:
 *   1. Accounts run SEQUENTIALLY (one Chrome window at a time)
 *   2. Opens Flipkart login → Request OTP
 *   3. Opens webmail tab, logs in with account password, extracts OTP
 *   4. Enters OTP on Flipkart → saves storageState to Postgres
 *   5. Returns open LoginSession (browser stays open) for balance scrape / gift cards
 *
 * LIMITS:
 *   MAX_BATCH_SIZE = 30
 *   MAX_LOGIN_ATTEMPTS = 1  (no multi-retry in current design)
 *
 * TEAM FAQ:
 *   Q: Alert says "started" but nothing happens?
 *   A: Watch the API terminal + Chrome windows. Login is async; refresh UI later.
 *
 *   Q: OTP fails?
 *   A: Password must decrypt; webmail must be reachable; Flipkart UI selectors may change.
 *
 *   Q: Where is Chrome path set?
 *   A: CHROME_EXECUTABLE_PATH env or auto-detect Windows/Linux paths below.
 * =============================================================================
 */
import fs from 'node:fs';
import type { Browser, BrowserContext, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Account } from '@flipkart/database';
import { prisma } from '@flipkart/database';
import { decryptAccountPassword } from './crypto';

chromium.use(StealthPlugin());

/** Per-account retry limit (Ritik: 1 attempt only). */
const MAX_LOGIN_ATTEMPTS = 1;
/** UI pagination and API LoginAccountsSchema both enforce 30 per batch. */
const MAX_BATCH_SIZE = 30;

export interface AccountLoginResult {

  accountId: string;

  email: string;

  success: boolean;

  session?: LoginSession;

  error?: string;

  attempts?: number;

}
export interface LoginSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  account: Account;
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

async function randomDelay(page: Page, minMs = 50, maxMs = 2000): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  await page.waitForTimeout(ms);
}

async function isLoggedIn(page: Page): Promise<boolean> {
  try {
    if (await page.locator('a[aria-label="Login"]').isVisible({ timeout: 1000 })) {
      return false;
    }
  } catch {}

  try {
    if (await page.locator('a[aria-label="Account"]').isVisible({ timeout: 1000 })) {
      return true;
    }
  } catch {}

  return false;
}

async function saveSession(context: BrowserContext, accountId: string): Promise<void> {
  const state = await context.storageState();
  await prisma.account.update({
    where: { id: accountId },
    data: { storageState: state as object, lastLoginAt: new Date(), status: 'Active' },
  });
}

/**
 * Extract OTP from webmail by reading the Flipkart email subject.
 * Opens webmail in a new tab, logs in, finds the Flipkart OTP email, and extracts the 6-digit code.
 */
async function extractOtpFromWebmail(page: Page, email: string, password: string): Promise<string> {
  // Navigate to webmail login
  await page.goto(
    'https://s784.bom1.mysecurecloudhost.com:2096/webmaillogout.cgi',
    { waitUntil: 'domcontentloaded', timeout: 60000 }
  );
  await randomDelay(page);

  // Fill webmail login form
  const emailInput = page.locator('#user');
  await emailInput.waitFor({ timeout: 10000 });
  await emailInput.fill(email);

  const passwordInput = page.locator('#pass');
  await passwordInput.waitFor({ timeout: 10000 });
  await passwordInput.fill(password);

  const loginButton = page.locator('#login_submit');
  await loginButton.click();

  // Wait for inbox to load — use 'load' instead of 'networkidle' because
  // Roundcube uses long-polling/AJAX which may keep network idle from ever firing.
  // Also add a small fixed delay to let Roundcube AJAX finish rendering the list.
  await page.waitForLoadState('load');
  await page.waitForTimeout(3000);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(2000);
  // Poll for the Flipkart OTP email with retries — the email may take a few
  // seconds to arrive after Flipkart sends the OTP.
  const deadline = Date.now() + 35000; // total ~35s polling window
  let latestMail = null;
  let subject = '';

  while (Date.now() < deadline) {
    // Re-locate the element each iteration in case the DOM updated
    const mailLocator = page.locator(
      "xpath=(//span[@class='subject']/a[span[contains(text(),'Flipkart Account')]])[1]"
    );

    if (await mailLocator.count() > 0) {
      subject = await mailLocator.first().innerText().catch(() => '');
      if (subject) {
        console.log(`[${email}] Webmail Subject: ${subject}`);
        const match = subject.match(/\b\d{6}\b/);
        if (match) {
          return match[0];
        }
      }
    }

    // Not found yet — wait and retry
    console.log(`[${email}] OTP email not yet visible, retrying in 2s...`);
    await page.waitForTimeout(2000);
    // Manual refresh to pick up new mail (Roundcube auto-refresh may be slow)
    try {
      // Try clicking Roundcube's "Refresh" button if available
      const refreshBtn = page.locator("button[title='Refresh'], a[title='Refresh'], img[alt='Refresh']");
      if (await refreshBtn.count() > 0) {
        await refreshBtn.first().click();
        await page.waitForTimeout(1500);
      }
    } catch {
      // Fallback: reload the page
      console.log(`[${email}] Refresh button not found, reloading page...`);
      await page.goto(
        'https://s784.bom1.mysecurecloudhost.com:2096/cpsess1260979660/3rdparty/roundcube/?_task=mail',
        { waitUntil: 'domcontentloaded', timeout: 30000 }
      );
      await page.waitForTimeout(3000);
    }
  }

  throw new Error('Flipkart OTP email not found in webmail after polling timeout');
}

/**
 * Perform the full login flow for ONE account using webmail-based OTP extraction.
 * The browser stays open after login completes.
 * Only ONE browser is launched at a time (sequential processing).
 */
async function performLoginAttempt(
  account: Account,
  plaintextPassword: string
): Promise<LoginSession | null> {
  const headless = process.env.HEADLESS === 'true';
  const executablePath = getChromePath();
  let browser: Browser | null = null;
  let context: BrowserContext | null = null;

  try {
    console.log(`\n========================================`);
    console.log(`[${account.email}] Launching browser...`);
    console.log(`========================================`);

    // Launch browser (non-headless by default so it stays visible)
    browser = await chromium.launch({
      headless,
      executablePath,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-blink-features=AutomationControlled',
        '--window-size=1920,1080',
      ],
    });

    console.log(`[${account.email}] Browser launched successfully`);

    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      ...(account.proxyUrl ? { proxy: { server: account.proxyUrl } } : {}),
    });

    // Open Flipkart login page
    const flipkartPage = await context.newPage();
    await flipkartPage.goto(
      'https://www.flipkart.com/account/login?ret=/',
      { waitUntil: 'domcontentloaded', timeout: 60000 }
    );
    await randomDelay(flipkartPage);

    // Check if already logged in
    if (await isLoggedIn(flipkartPage)) {
      await saveSession(context, account.id);
      console.log(`[${account.email}] Already logged in, session saved.`);
      return {
  browser,
  context,
  page: flipkartPage,
  account,
};
    }

    // Enter email
    const emailBox = flipkartPage.locator(
      "xpath=//form[@autocomplete]//label[contains(.,'Enter Email/Mobile number')]/preceding-sibling::input"
    );
    await emailBox.waitFor({ timeout: 10000 });
    await emailBox.fill(account.email);
    await randomDelay(flipkartPage, 300, 800);

    // Click "Request OTP"
    const otpButton = flipkartPage.locator(
      "xpath=//form[@autocomplete]//button[normalize-space()='Request OTP']"
    );
    await otpButton.waitFor({ timeout: 10000 });
    await otpButton.click();
    console.log(`[${account.email}] OTP requested.`);

    // Open webmail in a new tab to extract OTP
    const webmailPage = await context.newPage();
    const otp = await extractOtpFromWebmail(webmailPage, account.email, plaintextPassword);
    console.log(`[${account.email}] OTP extracted: ${otp}`);

    // Switch back to Flipkart tab
    await flipkartPage.bringToFront();
    await flipkartPage.waitForTimeout(2000);

    // Enter OTP into Flipkart's 6-digit input fields
    const otpSelectors = [
      "xpath=//form//input[@autocomplete and @maxlength='1']",
      "xpath=//input[@maxlength='1']",
      "xpath=//input[contains(@class, 'otp') or contains(@class, 'OTP') or contains(@class, 'digit')]",
      "xpath=//div[contains(@class, 'otp') or contains(@class, 'OTP') or contains(@class, 'digit')]//input",
      "xpath=//input[starts-with(@id, 'otp') or starts-with(@name, 'otp')]",
    ];

    let otpBoxes = null;
    let count = 0;

    // Retry loop: wait and poll for OTP boxes to appear (up to ~15s)
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      for (const selector of otpSelectors) {
        const loc = flipkartPage.locator(selector);
        count = await loc.count();
        if (count >= 6) {
          otpBoxes = loc;
          break;
        }
      }
      if (otpBoxes) break;
      await flipkartPage.waitForTimeout(1500);
    }
    console.log("Current URL:", flipkartPage.url());

    if (!otpBoxes || count < 6) {
      throw new Error('OTP input boxes not found (less than 6).');
    }

    for (let i = 0; i < otp.length; i++) {
      await otpBoxes.nth(i).fill(otp[i]);
      await randomDelay(flipkartPage, 80, 200);
    }


    const verifyButton = flipkartPage.locator(
      "//div[@id='container']//form//button[normalize-space()='Verify']"
    );

    await verifyButton.waitFor({
      state: "visible",
      timeout: 10000
    });

    await verifyButton.click();
    console.log(`[${account.email}] OTP entered.`);

await flipkartPage.waitForTimeout(5000);

console.log("URL after OTP:", flipkartPage.url());
console.log("Title:", await flipkartPage.title());

const loggedIn = await isLoggedIn(flipkartPage);
console.log("isLoggedIn =", loggedIn);



    // Wait for login to complete
    await flipkartPage.waitForTimeout(5000);

    // Verify login and save session
    if (await isLoggedIn(flipkartPage)) {
      await saveSession(context, account.id);
      console.log(`[${account.email}] Login successful, session saved.`);

      console.log(`[${account.email}] Balances saved.`);

      // Browser stays open — return it so the caller can keep a reference
      return {
        browser,
        context,
        page: flipkartPage,
        account,
      };
    } else {
      console.log(`[${account.email}] Login may not have completed — closing browser.`);
      // Close browser since login did not actually succeed
      if (browser) {
        try { await browser.close(); } catch { /* ignore */ }
      }
      return null;
    }

  } catch (err) {
    console.error(`[${account.email}] Login failed:`, err instanceof Error ? err.message : String(err));
    if (browser) {
      try { await browser.close(); } catch { /* ignore */ }
    }
    return null;
  }
}

/**
 * Log in one Flipkart account using webmail-based OTP extraction.
 * Decrypts the stored password; MAX_LOGIN_ATTEMPTS = 1.
 * Browser stays open after successful login (returned as session).
 */
export async function loginFlipkartAccount(account: Account): Promise<AccountLoginResult> {
  // Decrypt the stored password (handles both plaintext and encrypted)
  const plaintextPassword = decryptAccountPassword(account);

  if (!plaintextPassword) {
    return {
      accountId: account.id,
      email: account.email,
      success: false,
      error: 'No password found for this account — set a password in account settings',
      attempts: 0,
    };
  }

  let attempts = 0;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_LOGIN_ATTEMPTS; attempt++) {
    attempts = attempt;
    try {
      console.log(`[${account.email}] Attempt ${attempt}/${MAX_LOGIN_ATTEMPTS}...`);
     const session = await performLoginAttempt(
    account,
    plaintextPassword
);

if(session){

    return {
        accountId: account.id,
        email: account.email,
        success: true,
        attempts,
        session,
    };

}
      throw new Error('Browser returned null — login failed');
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

/**
 * Log in multiple accounts SEQUENTIALLY (one at a time).
 * Each account gets its own browser which stays open.
 * The function waits for each account to complete before starting the next.
 * Max 30 accounts per call.
 */
export async function loginFlipkartAccounts(accounts: Account[]): Promise<AccountLoginResult[]> {
  const batch = accounts.slice(0, MAX_BATCH_SIZE);
  const results: AccountLoginResult[] = [];

  console.log(`\n========================================`);
  console.log(`Starting ${batch.length} account(s) SEQUENTIALLY...`);
  console.log(`Each account will open in its OWN browser window`);
  console.log(`All browsers will STAY OPEN after script exits`);
  console.log(`========================================\n`);

  for (let i = 0; i < batch.length; i++) {
    const account = batch[i];
    console.log(`\n--- Processing account ${i + 1}/${batch.length}: ${account.email} ---`);
    const result = await loginFlipkartAccount(account);
    results.push(result);
    console.log(`--- Finished account ${i + 1}/${batch.length}: ${account.email} (${result.success ? 'SUCCESS' : 'FAILED'}) ---\n`);
  }

  const succeeded = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;

  console.log(`\n========================================`);
  console.log(`SUMMARY:`);
  console.log(`  ${succeeded}/${batch.length} account(s) logged in successfully`);
  console.log(`  ${failed}/${batch.length} account(s) failed`);
  if (failed > 0) {
  console.log("\nFailed Accounts:");

  results
    .filter((r) => !r.success)
    .forEach((r) => {
      console.log(`- ${r.email}`);
      console.log(`  Error: ${r.error}`);
    });
}
  console.log(`========================================`);
  console.log(`All accounts processed!`);
  console.log(`Browsers will REMAIN OPEN - close them manually`);
  console.log(`========================================\n`);

  return results;
}