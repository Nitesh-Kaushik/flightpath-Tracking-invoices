# SOP Library

## SOP-001: Onboard new operator

1. Super-admin creates member in Management → Members
2. Assign permissions (accounts, checkout, tracking, etc.)
3. Provide login URL and temporary password
4. Operator changes password in Account Settings
5. Operator imports or receives assigned accounts

## SOP-002: Add Flipkart account

1. Workspace → Accounts → Add or Import
2. Fill email, password, mobile, account type
3. Run **Sync OTP keys** if using OTP platform
4. Verify account appears in checkout picker

## SOP-003: Execute automated order

1. Workspace → Checkout — fill form
2. Submit → monitor Processing tab
3. If OTP requested: ensure SMS received or enter manual OTP
4. On Success: note Flipkart order ID in Processing row
5. Verify tracking entry appears (may require scraper run)

## SOP-004: Handle failed checkout

1. Open Processing → failed run → read error message
2. If CaptchaBlocked: manual login on Flipkart, retry later
3. If OTP timeout: fix APK/webhook, retry
4. Click **Retry** after fixing root cause

## SOP-005: Refresh SuperCoin balances

1. Workspace → Coupons
2. Click Fetch SuperCoins
3. Wait ~1–2 min per account (worker queue)
4. Refresh page to see updated balances

## SOP-006: Production deployment

1. Merge to `main` on GitHub
2. Run `deploy-to-vps.ps1` from dev machine
3. Verify health endpoints
4. Smoke login + inventory page
5. Notify operators

## SOP-007: Database backup

1. SSH to VPS
2. `pg_dump` flipkart_suite to dated file
3. Copy off-server to secure storage
4. Log backup in ops calendar

## SOP-008: Return/refund update

1. Tracking → Merged tab
2. Find order row
3. Set Return and Refund dropdowns
4. Export master report for finance if needed
