/**
 * =============================================================================
 * FILE: types.ts
 * TAB:  SuperCoins & Wallet balance
 * OWNER: Ritik (primary)
 *
 * WHAT: Types for balance rows from GET /api/accounts/balances.
 *
 * hasSession = true when Account.storageState exists (logged in via Accounts tab).
 * Balances are scraped by worker — never typed manually in UI.
 * =============================================================================
 */

/** Rows per page — matches Accounts tab pagination. */
export const SUPERCOINS_PAGE_SIZE = 30;

export interface AccountBalance {
  id: string;
  email: string;
  status: string;
  lastLoginAt?: string;
  superCoinBalance?: number;
  superCoinUpdatedAt?: string;
  walletBalance?: number;
  walletUpdatedAt?: string;
  /** true = storageState saved from Accounts-tab login → refresh will work */
  hasSession: boolean;
}
