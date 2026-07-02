/** Coupons tab — promo codes only (SuperCoins moved to supercoins feature). */
export interface Coupon {
  id: string;
  coupon: string;
  account: { email: string };
}
