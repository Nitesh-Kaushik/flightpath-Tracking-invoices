/**
 * @flipkart/automation — Playwright bots and helpers.
 *
 * Accounts tab exports:
 *   loginFlipkartAccount / loginFlipkartAccounts  → flipkart-account-login.ts
 *   FlipkartAccountBalanceScraper                 → account-balance-scraper.ts
 *   withRetry                                     → retry.ts
 *
 * Team guide: apps/web/src/features/workspace/TEAM_GUIDE.md
 */
export { FlipkartCheckoutBot } from './flipkart-checkout-bot';
export type { BotCallbacks, OrderRunContext } from './flipkart-checkout-bot';
export { otpSessionManager, extractOtpFromSms, FLIPKART_OTP_REGEX } from './otp-session-manager';
export { encrypt, decrypt, decryptCard, decryptGiftCard } from './crypto';
export { parseInvoicePdf, invoicesToExcel } from './invoice-parser';
export type { ParsedInvoice } from './invoice-parser';
export { FlipkartTrackingScraper } from './tracking-scraper';
export {
  FlipkartAccountBalanceScraper,
  FlipkartSuperCoinScraper,
} from './account-balance-scraper';
export type { AccountBalances } from './account-balance-scraper';
export {
  encryptAccountPassword,
  decryptAccountPassword,
  isAccountPasswordEncrypted,
} from './crypto';
export { withRetry } from './retry';
export { loginFlipkartAccount, loginFlipkartAccounts } from './flipkart-account-login';
export type { AccountLoginResult, LoginSession } from './flipkart-account-login';
export { runAutomation, AutomationAction } from './automation-runner';
export type { AutomationRequest, AutomationResult, AccountResult, GiftCardAddResult } from './automation-runner';
export { redeemGiftCards } from './flipkart-giftcard-add';
export type { GiftCard, GiftCardResult } from './flipkart-giftcard-add';