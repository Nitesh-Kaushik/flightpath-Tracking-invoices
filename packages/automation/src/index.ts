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
export { isOtpPlatformConfigured } from './otp-platform-client';
export {
  isInstamailWebmailConfigured,
  instamailWebmailLoginUrl,
  extractOtpFromEmailText,
} from './instamail-otp-client';
export {
  bankOfferSessionManager,
  type BankOfferOption,
} from './bank-offer-session-manager';
export { encrypt, decrypt, decryptCard, decryptGiftCard } from './crypto';
export { parseInvoicePdf, invoicesToExcel } from './invoice-parser';
export type { ParsedInvoice } from './invoice-parser';
export { FlipkartTrackingScraper } from './tracking-scraper';
export { FlipkartTrackingSyncBot, TrackingSyncCancelledError } from './flipkart-tracking-sync';
export type {
  TrackingSyncPeriod,
  TrackingSyncStatus,
  TrackingSyncProgress,
  TrackingSyncCallbacks,
} from './flipkart-tracking-sync';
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
export type { AccountLoginResult } from './flipkart-account-login';
