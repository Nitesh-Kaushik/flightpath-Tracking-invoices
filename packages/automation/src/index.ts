/**
 * @flipkart/automation — Playwright bots and helpers.
 *
 * Accounts / Gift Cards (Ritik PR #31):
 *   runAutomation / AutomationAction     → automation-runner.ts (main entry)
 *   loginFlipkartAccount(s)              → flipkart-account-login.ts (webmail OTP, sequential)
 *   FlipkartAccountBalanceScraper        → account-balance-scraper.ts (from open page)
 *   redeemGiftCards                      → flipkart-giftcard-add.ts
 *
 * Team guide: apps/web/src/features/workspace/TEAM_GUIDE.md
 */
export { resolveChromeExecutable, requireChromeExecutable } from './chrome-path';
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
export type { AccountLoginResult, LoginSession } from './flipkart-account-login';
export { runAutomation, AutomationAction } from './automation-runner';
export type { AutomationRequest, AutomationResult, AccountResult, GiftCardAddResult } from './automation-runner';
export { redeemGiftCards } from './flipkart-giftcard-add';
export type { GiftCard, GiftCardResult } from './flipkart-giftcard-add';
export { persistAccountFields } from './persist-account';
