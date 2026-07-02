/**
 * =============================================================================
 * FILE: retry.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Generic retry wrapper for Playwright operations (login, scrape).
 * DEFAULT: 3 attempts with linear backoff — matches web retry-fetch.ts cap.
 *
 * Used by: flipkart-account-login.ts, account-balance-scraper.ts
 * =============================================================================
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; delayMs?: number; label?: string } = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const delayMs = options.delayMs ?? 800;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, delayMs * attempt));
      }
    }
  }

  const label = options.label ? ` (${options.label})` : '';
  if (lastError instanceof Error) {
    throw new Error(`${lastError.message}${label} [failed after ${maxAttempts} attempts]`);
  }
  throw new Error(`Operation failed${label} after ${maxAttempts} attempts`);
}
