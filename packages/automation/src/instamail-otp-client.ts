import fs from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright';
import { extractOtpFromSms } from './otp-session-manager';

const DEFAULT_WEBMAIL_URL = 'https://s784.bom1.mysecurecloudhost.com:2096/';

export function instamailWebmailLoginUrl(): string {
  const raw = process.env.INSTAMAIL_WEBMAIL_URL?.trim() || DEFAULT_WEBMAIL_URL;
  return raw.replace(/webmaillogout\.cgi.*$/i, '').replace(/\/?$/, '/');
}

export function isInstamailWebmailConfigured(): boolean {
  return Boolean(instamailWebmailLoginUrl());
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

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function extractOtpFromEmailText(text: string): string | null {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!/flipkart|fkrt/i.test(normalized)) return null;

  const fromSms = extractOtpFromSms(normalized);
  if (fromSms) return fromSms;

  const patterns = [
    /(\d{6})\s+is\s+(?:your|the)\s+OTP/i,
    /OTP(?:\s+is|\s*:|\s+code)?\s*[:\-]?\s*(\d{6})/i,
    /verification\s+code\s*[:\-]?\s*(\d{6})/i,
    /one[- ]time\s+password\s*[:\-]?\s*(\d{6})/i,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1] && /^\d{6}$/.test(match[1])) return match[1];
  }

  const generic = normalized.match(/\b(\d{6})\b/);
  return generic?.[1] && /^\d{6}$/.test(generic[1]) ? generic[1] : null;
}

/** Attach handler so "No subject" / alert dialogs never block the bot. */
function attachDialogAutoDismiss(page: Page): void {
  page.on('dialog', async (dialog) => {
    console.warn(`[instamail] Dismissing dialog: ${dialog.message().slice(0, 80)}`);
    await dialog.dismiss().catch(() => {});
  });
}

function roundcubeInboxUrl(currentUrl: string): string | null {
  if (!/roundcube/i.test(currentUrl)) return null;
  try {
    const u = new URL(currentUrl);
    u.searchParams.set('_task', 'mail');
    u.searchParams.set('_mbox', 'INBOX');
    u.searchParams.delete('_action');
    u.searchParams.delete('_id');
    u.searchParams.delete('_uid');
    u.searchParams.delete('_framed');
    u.searchParams.delete('_search');
    return u.toString();
  } catch {
    return null;
  }
}

function roundcubeBaseFromUrl(currentUrl: string): string | null {
  if (!/roundcube/i.test(currentUrl)) return null;
  try {
    const u = new URL(currentUrl);
    u.search = '';
    return u.toString();
  } catch {
    return null;
  }
}

async function isOnComposeScreen(page: Page): Promise<boolean> {
  const url = page.url();
  if (/_action=compose/i.test(url)) return true;
  const title = await page.title().catch(() => '');
  if (/compose/i.test(title)) return true;
  return page
    .locator('#compose-subject, #composebody, .mce-content-body, input[name="_to"]')
    .first()
    .isVisible({ timeout: 500 })
    .catch(() => false);
}

/** Force Roundcube to INBOX — never Compose / Send. */
async function ensureInboxOnly(page: Page): Promise<void> {
  await page.keyboard.press('Escape').catch(() => {});

  const cancelBtn = page.locator(
    '.ui-dialog-buttonset button:has-text("Cancel"), button:has-text("Cancel"), input[value="Cancel"]',
  ).first();
  if (await cancelBtn.isVisible({ timeout: 500 }).catch(() => false)) {
    await cancelBtn.click({ timeout: 1500 }).catch(() => {});
    await sleep(300);
  }

  if (await isOnComposeScreen(page)) {
    console.warn('[instamail] On Compose screen — redirecting to INBOX');
    const inboxUrl = roundcubeInboxUrl(page.url());
    if (inboxUrl) {
      await page.goto(inboxUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await sleep(800);
    }
  }

  const inboxLink = page.locator(
    '#mailboxlist li.inbox a, #mailboxlist .mailbox.inbox a, a[href*="_mbox=INBOX"]',
  ).first();
  if (await inboxLink.isVisible({ timeout: 2000 }).catch(() => false)) {
    await inboxLink.click({ timeout: 3000 }).catch(() => {});
    await sleep(500);
  }

  if (await isOnComposeScreen(page)) {
    const base = roundcubeBaseFromUrl(page.url());
    if (base) {
      await page.goto(`${base}?_task=mail&_mbox=INBOX`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await sleep(800);
    }
  }

  await page.locator('#messagelist').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
}

async function openRoundcubeInbox(page: Page): Promise<void> {
  const url = page.url();

  if (/roundcube/i.test(url)) {
    await ensureInboxOnly(page);
    return;
  }

  const rcHref = await page.locator('a[href*="roundcube"]').first().getAttribute('href').catch(() => null);
  if (rcHref) {
    const absolute = rcHref.startsWith('http') ? rcHref : new URL(rcHref, url).toString();
    const inboxUrl = roundcubeInboxUrl(absolute) ?? `${absolute.split('?')[0]}?_task=mail&_mbox=INBOX`;
    console.log('[instamail] Opening Roundcube INBOX');
    await page.goto(inboxUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(1000);
    await ensureInboxOnly(page);
    return;
  }

  throw new Error('[instamail] Roundcube link not found after webmail login');
}

async function loginToWebmail(page: Page, email: string, password: string): Promise<void> {
  const loginUrl = instamailWebmailLoginUrl();
  console.log(`[instamail] Login ${loginUrl} as ${email}`);

  await page.goto(loginUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(800);

  if (!/roundcube/i.test(page.url())) {
    const userInput = page.locator('#user, input[name="user"]').first();
    const passInput = page.locator('#pass, input[name="pass"], input[type="password"]').first();

    if (await userInput.isVisible({ timeout: 4000 }).catch(() => false)) {
      await userInput.fill(email);
      await passInput.fill(password);

      const loginBtn = page.locator('#login_submit, input[type="submit"], button[type="submit"]').first();
      if (await loginBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await loginBtn.click();
      } else {
        await page.keyboard.press('Enter');
      }
      await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});
      await sleep(2000);
    }
  }

  await openRoundcubeInbox(page);
  console.log(`[instamail] INBOX ready — ${page.url().slice(0, 100)}`);
}

/** Refresh inbox via list-toolbar only — never Send / Compose buttons. */
async function refreshInbox(page: Page): Promise<void> {
  await ensureInboxOnly(page);

  const refreshBtn = page.locator('#rcmtoolbar button.refresh, #toolbar-list-button.refresh').first();
  if (await refreshBtn.isVisible({ timeout: 1200 }).catch(() => false)) {
    await refreshBtn.click({ timeout: 2000 }).catch(() => {});
    await sleep(900);
    return;
  }

  const inboxUrl = roundcubeInboxUrl(page.url());
  if (inboxUrl) {
    await page.goto(inboxUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await sleep(700);
  }
}

async function readMessageListText(page: Page): Promise<{ key: string; text: string }[]> {
  await ensureInboxOnly(page);
  const rows: { key: string; text: string }[] = [];
  const table = page.locator('#messagelist tbody tr, #messagelist tr.message');
  const count = await table.count().catch(() => 0);

  for (let i = 0; i < Math.min(count, 12); i++) {
    const row = table.nth(i);
    const text = (await row.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    if (!text || /no messages/i.test(text)) continue;
    rows.push({ key: `${i}:${text.slice(0, 120)}`, text });
  }
  return rows;
}

async function readOpenedMessageBody(page: Page): Promise<string> {
  const frameText = await page
    .frameLocator('iframe[name="messagecontframe"]')
    .locator('body')
    .innerText({ timeout: 4000 })
    .catch(() => '');
  if (frameText.trim()) return frameText;

  for (const sel of ['#messagebody', '.message-htmlpart', '.message-part']) {
    const el = page.locator(sel).first();
    if (await el.isVisible({ timeout: 1000 }).catch(() => false)) {
      const text = await el.innerText().catch(() => '');
      if (text.trim()) return text;
    }
  }
  return '';
}

async function openFlipkartMessageAndExtractOtp(page: Page): Promise<string | null> {
  await ensureInboxOnly(page);
  const rows = page.locator('#messagelist tbody tr, #messagelist tr.message');
  const count = await rows.count().catch(() => 0);

  for (let i = 0; i < Math.min(count, 12); i++) {
    const row = rows.nth(i);
    const preview = (await row.innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (!/flipkart|fkrt|otp|verification/i.test(preview)) continue;

    await row.dblclick({ timeout: 3000 }).catch(() => row.click({ timeout: 3000 }).catch(() => {}));
    await sleep(800);
    const body = await readOpenedMessageBody(page);
    const otp = extractOtpFromEmailText(`${preview}\n${body}`);
    if (otp) return otp;

    await ensureInboxOnly(page);
  }
  return null;
}

async function findOtpInInbox(page: Page, seenKeys: Set<string>): Promise<string | null> {
  await refreshInbox(page);

  const rows = await readMessageListText(page);
  for (const row of rows) {
    const otpFromPreview = extractOtpFromEmailText(row.text);
    if (otpFromPreview && !seenKeys.has(row.key)) {
      seenKeys.add(row.key);
      return otpFromPreview;
    }
  }

  return openFlipkartMessageAndExtractOtp(page);
}

export async function waitForOtpFromInstamailWebmail(
  email: string,
  password: string,
  sinceMs: number,
  signal: AbortSignal,
): Promise<string | null> {
  if (!password) {
    console.warn(`[instamail] No password for ${email}`);
    return null;
  }

  const deadline = Date.now() + Number(process.env.OTP_TIMEOUT_MS ?? 300_000);
  const headless = process.env.HEADLESS === 'true';
  const executablePath = getChromePath();
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      headless,
      executablePath,
      args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
    });
    const page = await browser.newPage();
    attachDialogAutoDismiss(page);

    await loginToWebmail(page, email, password);

    const seenKeys = new Set<string>();
    for (const row of await readMessageListText(page)) {
      if (!extractOtpFromEmailText(row.text)) seenKeys.add(row.key);
    }

    console.log(`[instamail] Polling INBOX for Flipkart OTP — ${email}`);

    while (!signal.aborted && Date.now() < deadline) {
      if (Date.now() < sinceMs + 3000) {
        await sleep(2000);
        continue;
      }

      const otp = await findOtpInInbox(page, seenKeys);
      if (otp) {
        console.log(`[instamail] OTP found: ${email}`);
        return otp;
      }
      await sleep(Number(process.env.INSTAMAIL_POLL_MS ?? 5000));
    }
  } catch (err) {
    if (!signal.aborted) {
      console.warn('[instamail] Error:', err instanceof Error ? err.message : String(err));
    }
  } finally {
    await browser?.close().catch(() => {});
  }

  return null;
}
