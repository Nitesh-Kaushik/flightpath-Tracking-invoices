# @flipkart/automation

Playwright RPA bots for Flipkart account management — login, gift card redemption, balance scraping, and checkout automation.

## Entry Points

| File | Purpose |
|------|---------|
| `automation-runner.ts` | **Orchestrator** — receives action from frontend (`LOGIN` / `ADD_GIFT_CARD`), calls login + gift card add + balance scrape |
| `flipkart-account-login.ts` | Login accounts (single, selected, or all) via email/password + OTP |
| `flipkart-giftcard-add.ts` | Add gift cards to an already-logged-in account session |
| `account-balance-scraper.ts` | Scrape SuperCoin & wallet balances after login |
| `flipkart-checkout-bot.ts` | Full checkout bot (cart inject, coupon, payment, captcha) |

## How Automation Runner Works

```
Frontend request → runAutomation({ accounts, action, giftCardIds })
                         │
                    ┌────┴────┐
                    │         │
                  LOGIN   ADD_GIFT_CARD
                    │         │
              loginAccounts  loginAccounts
                    │         │
              scrapeBalances  redeemGiftCards → scrapeBalances
```

### LOGIN action
1. Login accounts sequentially via webmail OTP
2. Scrape SuperCoin & wallet balance for each successful login
3. Save balances to DB

### ADD_GIFT_CARD action
1. Fetch & decrypt gift cards from DB by `giftCardIds`
2. Login accounts sequentially
3. For each logged-in account → `redeemGiftCards()` — opens gift card page, fills card# + PIN, submits, detects success/error, reloads for next card
4. Scrape & save updated balances

## Gift Card Add Flow (`flipkart-giftcard-add.ts`)

```
navigateToGiftCardPage()
  → Click "ADD A GIFT CARD" (tries multiple selectors)
  → Find input fields (card#, PIN) + submit button via findVisible()
  → Fill & submit
  → Check page text for error keywords
  → Reload page for next card
```

**Error detection regex**: `invalid card number | already added | expired | incorrect | not valid | sorry | could not | please enter`

## Login Flow (`flipkart-account-login.ts`)

- Isolated Chrome profile per account in `%TEMP%/flipkart-login-profiles/<id>`
- Opens Flipkart, enters email/password, waits for OTP (via APK or manual)
- On success → saves `storageState.json` to Account row in Postgres
- Limits: max 30 parallel logins, 3 retry attempts per account

## Exports (from `index.ts`)

| Export | Source |
|--------|--------|
| `runAutomation`, `AutomationAction` | automation-runner |
| `loginFlipkartAccount`, `loginFlipkartAccounts` | flipkart-account-login |
| `redeemGiftCards` | flipkart-giftcard-add |
| `FlipkartCheckoutBot` | flipkart-checkout-bot |
| `FlipkartAccountBalanceScraper`, `FlipkartSuperCoinScraper` | account-balance-scraper |
| `encrypt`, `decrypt`, `decryptCard`, `decryptGiftCard` | crypto |
| `otpSessionManager`, `extractOtpFromSms` | otp-session-manager |
| `withRetry` | retry |
| `parseInvoicePdf`, `invoicesToExcel` | invoice-parser |
| `FlipkartTrackingScraper` | tracking-scraper |