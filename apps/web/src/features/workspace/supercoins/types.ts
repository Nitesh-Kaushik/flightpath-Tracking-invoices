/** SuperCoins & Wallet balance tab — data from GET /api/accounts/balances. */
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
  hasSession: boolean;
}
