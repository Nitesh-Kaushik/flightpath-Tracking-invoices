/**
 * Headed Playwright browser for manual step demos.
 * Logs every click to logs/playwright-demo/*.jsonl — share that file after your demo.
 *
 * Usage (from repo root after build):
 *   npm run demo -w @flipkart/automation
 *   npm run demo -w @flipkart/automation -- https://www.flipkart.com/some-product/p/...
 */
import * as fs from 'fs';
import * as path from 'path';
import { chromium } from 'playwright';

const startUrl = process.argv[2]?.trim() || 'https://www.flipkart.com';
const repoRoot = path.resolve(__dirname, '../../..');
const logDir = path.join(repoRoot, 'logs', 'playwright-demo');
fs.mkdirSync(logDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const logFile = path.join(logDir, `session-${stamp}.jsonl`);

function appendLog(event: Record<string, unknown>): void {
  const line = JSON.stringify({ t: new Date().toISOString(), ...event });
  fs.appendFileSync(logFile, `${line}\n`, 'utf8');
  console.log(line);
}

async function main(): Promise<void> {
  appendLog({ type: 'session_start', url: startUrl, logFile });

  const browser = await chromium.launch({
    headless: false,
    slowMo: 80,
    args: ['--start-maximized'],
  });

  const context = await browser.newContext({
    viewport: null,
    geolocation: undefined,
    permissions: [],
  });
  const page = await context.newPage();

  await page.exposeFunction('__demoLog', (payload: Record<string, unknown>) => {
    appendLog(payload);
  });

  await page.addInitScript(() => {
    const send = (payload: Record<string, unknown>) => {
      const fn = (window as unknown as { __demoLog?: (p: Record<string, unknown>) => void }).__demoLog;
      fn?.(payload);
    };

    document.addEventListener(
      'click',
      (e) => {
        const el = e.target as HTMLElement;
        if (!el || el.tagName === 'HTML' || el.tagName === 'BODY') return;
        const rect = el.getBoundingClientRect();
        send({
          type: 'click',
          text: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160),
          tag: el.tagName,
          id: el.id || null,
          role: el.getAttribute('role'),
          ariaLabel: el.getAttribute('aria-label'),
          placeholder: (el as HTMLInputElement).placeholder || null,
          className: String(el.className || '').slice(0, 100),
          x: Math.round(rect.x + rect.width / 2),
          y: Math.round(rect.y + rect.height / 2),
          pageUrl: location.href,
        });
      },
      true,
    );
  });

  console.log('');
  console.log('=== PLAYWRIGHT DEMO MODE (ready) ===');
  console.log('1. Browser khulega — tum Flipkart par steps dikhao (click, scroll, type).');
  console.log('2. Har click automatically log ho raha hai.');
  console.log(`3. Log file: ${logFile}`);
  console.log('4. Inspector khulega — wahan bhi steps dekh sakte ho.');
  console.log('5. Khatam karne par browser band karo ya terminal me Ctrl+C.');
  console.log('6. Mujhe ye bhejo: log file + short note / screenshots.');
  console.log('');

  await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  appendLog({ type: 'page_loaded', url: page.url() });

  await page.pause();

  await new Promise<void>((resolve) => {
    browser.on('disconnected', () => resolve());
  });

  appendLog({ type: 'session_end' });
}

main().catch((err) => {
  console.error('[demo-browser] Failed:', err);
  process.exit(1);
});
