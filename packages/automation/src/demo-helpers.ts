import * as fs from 'fs';
import * as path from 'path';
import type { Page } from 'playwright';

let logFilePath: string | null = null;

export function isDemoAtProductPage(): boolean {
  return process.env.DEMO_AT_PRODUCT_PAGE === 'true' || process.env.DEMO_AT_PRODUCT_PAGE === '1';
}

export function getDemoLogFile(): string {
  if (!logFilePath) {
    const repoRoot = path.resolve(__dirname, '../../..');
    const logDir = path.join(repoRoot, 'logs', 'playwright-demo');
    fs.mkdirSync(logDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    logFilePath = path.join(logDir, `order-run-${stamp}.jsonl`);
  }
  return logFilePath;
}

export function demoLog(event: Record<string, unknown>): void {
  const line = JSON.stringify({ t: new Date().toISOString(), ...event });
  fs.appendFileSync(getDemoLogFile(), `${line}\n`, 'utf8');
  console.log(line);
}

/** Bot stops intentionally after product-page demo — not a failure. */
export class DemoRecordingCompleteError extends Error {
  readonly logFile: string;

  constructor(logFile: string) {
    super('DEMO_RECORDING_COMPLETE');
    this.name = 'DemoRecordingCompleteError';
    this.logFile = logFile;
  }
}

export async function attachDemoClickLogger(page: Page): Promise<void> {
  await page.exposeFunction('__demoLog', (payload: Record<string, unknown>) => {
    demoLog(payload);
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
}

async function injectDemoBanner(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.getElementById('flipkart-suite-demo-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'flipkart-suite-demo-banner';
    banner.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#7c3aed;color:#fff;padding:14px 16px;text-align:center;font:700 15px/1.4 system-ui,sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.35)';
    banner.innerHTML =
      '🎬 <b>PLAYWRIGHT DEMO RECORDING</b> — Bot STOPPED here. Manually click your steps (delivery, offers, buy now…). ' +
      '<span style="font-weight:500">Browser band karo jab demo khatam ho.</span>';
    document.body.prepend(banner);
  });
}

/**
 * Stop bot at product page. User manually demos steps; clicks are logged.
 * Ends when browser/context closes — bot does NOT continue to buy/checkout.
 */
export async function runProductPageDemoRecording(
  page: Page,
  meta: { runId: string; productUrl: string },
): Promise<never> {
  if (!isDemoAtProductPage()) {
    throw new Error('runProductPageDemoRecording called without DEMO_AT_PRODUCT_PAGE');
  }

  const logFile = getDemoLogFile();
  await attachDemoClickLogger(page);
  await injectDemoBanner(page);
  await page.bringToFront().catch(() => {});

  demoLog({ type: 'demo_recording_started', ...meta, logFile });

  console.log('');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  PLAYWRIGHT DEMO RECORDING STARTED                           ║');
  console.log('║  Bot STOPPED at product page — buy/checkout steps SKIPPED    ║');
  console.log('║  Purple banner dikhega browser ke top par                    ║');
  console.log('║  Manually steps dikhao — har click log ho raha hai           ║');
  console.log(`║  Log: ${logFile}`);
  console.log('║  Browser band karo = recording done                          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('');

  const context = page.context();
  await new Promise<void>((resolve) => {
    const done = () => resolve();
    context.on('close', done);
    page.on('close', () => {
      if (context.pages().length === 0) done();
    });
  });

  demoLog({ type: 'demo_recording_ended', logFile });
  throw new DemoRecordingCompleteError(logFile);
}
