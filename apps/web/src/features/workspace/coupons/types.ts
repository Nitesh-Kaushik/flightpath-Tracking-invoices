/**
 * =============================================================================
 * FILE: types.ts
 * TAB:  Coupons
 * OWNER: Ritik (primary)
 *
 * WHAT: Type for one coupon row. SuperCoins were REMOVED from this tab —
 *       see features/workspace/supercoins/ for balance data.
 *
 * CSV IMPORT COLUMNS: coupon, account (account = Flipkart email string)
 * =============================================================================
 */

export interface Coupon {
  id: string;
  coupon: string;
  account: { email: string };
}
