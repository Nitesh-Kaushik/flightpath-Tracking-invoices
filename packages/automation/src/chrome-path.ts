import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/**
 * Resolve a real Google Chrome / Chromium binary for Playwright.
 * Prefer system Chrome over Playwright's bundled headless shell — Flipkart
 * login/OTP is unreliable (and often missing) with chrome-headless-shell.
 */
export function resolveChromeExecutable(): string | undefined {
  const env = process.env.CHROME_EXECUTABLE_PATH?.trim();
  if (env && fs.existsSync(env)) return env;

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];

  return candidates.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

export function requireChromeExecutable(): string {
  const chrome = resolveChromeExecutable();
  if (chrome) return chrome;
  throw new Error(
    'Google Chrome not found. Install Chrome from https://www.google.com/chrome/ ' +
      'or set CHROME_EXECUTABLE_PATH to chrome.exe. ' +
      '(Flipkart sync needs real Chrome — Playwright headless-shell is not enough.)',
  );
}
