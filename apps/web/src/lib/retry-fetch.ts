'use client';

/**
 * Retries failed API calls from workspace tabs (accounts, coupons, supercoins).
 * Retries network errors, 5xx, and 429 only — not 4xx validation/auth failures.
 */
import { apiFetch, ApiError } from './api';
/** Call apiFetch with up to 3 attempts on transient failures. */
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
