'use client';

/**
 * =============================================================================
 * FILE: retry-fetch.ts
 * USED BY: All workspace tabs (accounts, coupons, supercoins)
 *
 * WHAT: Wraps apiFetch with up to 3 retries on transient failures.
 *
 * RETRIES ON: network error (status 0), HTTP 5xx, HTTP 429 (rate limit)
 * DOES NOT RETRY: 4xx (bad request, auth, validation) — fix the request instead
 *
 * Same 3-attempt cap as packages/automation/src/retry.ts (Playwright side).
 * =============================================================================
 */
import { apiFetch, ApiError } from './api';

export async function apiFetchWithRetry<T = unknown>(
  path: string,
  options: RequestInit = {},
  maxAttempts = 3,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await apiFetch<T>(path, options);
    } catch (err) {
      lastError = err;
      const retryable =
        err instanceof ApiError &&
        (err.status === 0 || err.status >= 500 || err.status === 429);
      if (!retryable || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
  throw lastError;
}
