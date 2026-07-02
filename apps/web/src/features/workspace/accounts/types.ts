/**
 * =============================================================================
 * FILE: types.ts
 * TAB:  Flipkart Accounts
 * OWNER: Ritik (primary) — Issue #4
 *
 * WHAT: Shared TypeScript types and constants for the Accounts tab.
 *       Import these in other files in this folder — do not duplicate types.
 *
 * TEAM FAQ:
 *   Q: Where is "30 per page" defined?
 *   A: ACCOUNTS_PAGE_SIZE below — must match API LoginAccountsSchema max (30).
 *
 *   Q: What is storageState?
 *   A: Not in this file — it's on the DB Account row after Playwright login.
 *      SuperCoins tab uses it via hasSession flag from /api/accounts/balances.
 * =============================================================================
 */

/** Max accounts shown per page AND max ids sent in one login batch. */
export const ACCOUNTS_PAGE_SIZE = 30;

/** Row shape returned by GET /api/accounts (passwords never included). */
export interface Account {
  id: string;
  email: string;
  domainEmail?: string;
  gmail?: string;
  mobile?: string;
  otpKey?: string;
  url?: string;
  proxyUrl?: string;
  accountType: string;
  status: string;
  manualOtp: boolean;
  lastLoginAt?: string;
}

/** One result from POST /api/accounts/login (per account in batch). */
export interface LoginResult {
  accountId: string;
  email: string;
  success: boolean;
  error?: string;
}

/** Form fields for "New Account" modal — maps to POST /api/accounts body. */
export interface AccountFormState {
  email: string;
  password: string;
  domainEmail: string;
  gmail: string;
  accountType: string;
  url: string;
  proxyUrl: string;
  manualOtp: boolean;
  mobile: string;
  otpKey: string;
}

/** Default empty form when opening "New Account" modal. */
export const emptyAccountForm = (): AccountFormState => ({
  email: '',
  password: '',
  domainEmail: '',
  gmail: '',
  accountType: 'Gmail',
  url: 'https://www.flipkart.com',
  proxyUrl: '',
  manualOtp: false,
  mobile: '',
  otpKey: '',
});
