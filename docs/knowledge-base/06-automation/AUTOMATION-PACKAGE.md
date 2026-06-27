# Automation Package Reference (`@flipkart/automation`)

**Path:** `packages/automation/src/`

## Business Purpose

Headless browser automation for Flipkart: checkout, SuperCoin scrape, tracking scrape, invoice PDF parsing, and cryptographic helpers for payment secrets.

## Public exports (`index.ts`)

| Export | Type | File |
|--------|------|------|
| FlipkartCheckoutBot | class | flipkart-checkout-bot.ts |
| FlipkartSuperCoinScraper | class | supercoin-scraper.ts |
| FlipkartTrackingScraper | class | tracking-scraper.ts |
| otpSessionManager | singleton | otp-session-manager.ts |
| encrypt, decrypt, decryptCard, decryptGiftCard | functions | crypto.ts |
| encryptAccountPassword, decryptAccountPassword | functions | crypto.ts |
| parseInvoicePdf, invoicesToExcel | functions | invoice-parser.ts |

## FlipkartCheckoutBot — detailed methods

| Method | Visibility | Description |
|--------|------------|-------------|
| constructor(callbacks) | public | BotCallbacks for status/notification |
| launch(proxyUrl?) | public | Start Playwright browser |
| close() | public | Tear down browser |
| restoreSession(account) | public | Load storageState from DB |
| saveSession(accountId) | public | Persist storageState |
| execute(ctx) | public | Full checkout pipeline |
| login(ctx) | public | OTP login flow |
| addToCartAndValidate(ctx) | public | Cart + price/delivery checks |
| applyOffers(ctx) | public | Coupon + SuperCoin UI |
| processPayment(ctx) | public | Route by PaymentOption |
| placeOrder(ctx) | public | Confirm and scrape order ID |

**Private helpers:** randomDelay, humanType, detectCaptcha, payCod, payCard, payGiftCard, scrapeCartTotal, getChromePath

## OtpSessionManager

| Method | Parameters | Returns |
|--------|------------|---------|
| createSession | accountEmail, orderRunId? | sessionId |
| waitForOtp | sessionId | Promise\<string\> (120s timeout) |
| resolveOtp | OtpPayload | void |
| resolveManualOtp | sessionId, otp | void |

## Environment dependencies

| Variable | Used by |
|----------|---------|
| HEADLESS | All Playwright classes |
| CHROME_EXECUTABLE_PATH | Browser launch |
| ENCRYPTION_KEY | crypto.ts |
| DATABASE_URL | Session persistence via Prisma |

## Error handling

- Bot catches errors → updates OrderRun status Failed + errorMessage
- Captcha → CaptchaBlocked status + notification
- OTP timeout → reject promise → failed job

## Performance

- One browser per job; close after execute
- Stealth plugin adds overhead — required for Flipkart

## Testing strategy

- Unit: crypto roundtrip, extractOtpFromSms regex
- Integration: mock Playwright Page for scrapers
- E2E: staging account only (manual, CI skip)

## Dependencies

playwright, playwright-extra, puppeteer-extra-plugin-stealth, @flipkart/database
