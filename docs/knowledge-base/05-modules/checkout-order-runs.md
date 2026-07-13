# Module: Checkout & Order Runs

## Business Purpose

Queue and execute automated Flipkart checkout jobs using stored accounts, payment methods, coupons, and address data — with real-time status for operators.

## Functional Overview

- Create order run from checkout form
- BullMQ worker executes Playwright bot per `repeatCount`
- Live status on dashboard via Socket.io
- Manual OTP injection for stuck runs
- Retry failed runs
- Concurrency limit from system settings

## Technical Overview

| Component | Path |
|-----------|------|
| API routes | `apps/api/src/routes/order-runs.ts` |
| Queue | `apps/api/src/queues/order-queue.ts` |
| Worker | `apps/api/src/worker.ts` |
| Bot | `packages/automation/src/flipkart-checkout-bot.ts` |
| UI | `apps/web/src/app/workspace/checkout/page.tsx`, `processing/page.tsx` |

## Architecture Diagram

```mermaid
flowchart LR
    UI[Checkout UI] --> API[POST order-runs]
    API --> DB[(OrderRun)]
    API --> Q[order-runs queue]
    Q --> W[Worker]
    W --> Bot[FlipkartCheckoutBot]
    Bot --> FK[Flipkart.com]
    W --> Socket[Socket.io]
    Socket --> UI
```

## Database Tables Used

- `OrderRun`, `OrderRunAccount`, `Account`, `Card`, `GiftCard`, `Coupon`
- `OtpSession`, `Notification`, `SystemSetting`

## APIs Used

| Method | Path | Permission |
|--------|------|------------|
| POST | `/api/order-runs` | checkout |
| POST | `/api/order-runs/import` | checkout (bulk CSV rows) |
| GET | `/api/order-runs/:id/otp/pending` | processingOrders |
| GET | `/api/order-runs` | processingOrders |
| POST | `/api/order-runs/:id/retry` | processingOrders |
| POST | `/api/order-runs/:id/otp/manual` | processingOrders |

## FlipkartCheckoutBot — Function Reference

| Method | Parameters | Returns | Errors |
|--------|------------|---------|--------|
| `execute(ctx)` | OrderRunContext | void | Sets Failed status |
| `login(ctx)` | account, coupon | void | CaptchaBlocked, OTP timeout |
| `ensureShippingAddress(ctx)` | run address fields | void | Address form not found |
| `addToCartAndValidate(ctx)` | run constraints | void | ConstraintFailed |
| `processPayment(ctx)` | paymentOption | void | Payment errors |
| `placeOrder(ctx)` | — | orderId \| null | — |

**OrderRunContext:** `{ run, account, coupon }` + decrypted card/gift if applicable.

## Sequence Diagram

```mermaid
sequenceDiagram
    participant O as Operator
    participant API
    participant Q as BullMQ
    participant B as Bot
    participant OTP

    O->>API: POST /order-runs
    API->>Q: add job
    Q->>B: execute
    B->>OTP: waitForOtp
    OTP-->>B: otp
    B->>B: cart, pay, place
    B->>API: status updates
    API-->>O: socket events
```

## Business Rules

- Multiple linked accounts rotate across `repeatCount` iterations (`accounts[i % N]`)
- Active coupon for account applied if exists
- `repeatCount` loops full pipeline
- Card/gift must belong to same owner (ownerScope check on create)

## Security Considerations

- Payment secrets decrypted only in worker memory
- Members can only create runs with their own accounts/cards

## Performance Considerations

- Default concurrency: 2 (configurable 1–10)
- Each run = full browser session — resource intensive
- SuperCoin worker concurrency: 1 (separate queue)

## Logging & Monitoring

- Order status in DB + socket
- Failed jobs: `errorMessage` on OrderRun
- Monitor: worker logs, Redis queue depth

## Common Failures

| Symptom | Cause | Fix |
|---------|-------|-----|
| Stuck on LoggingIn | OTP not received | Check APK webhook, manual OTP |
| CaptchaBlocked | Flipkart bot detection | Manual intervention, proxy |
| ConstraintFailed | Price/delivery mismatch | Adjust run constraints |
| Worker not running | Missing `--worker` | VPS compose command includes worker |

## Team Cloud Access (how members use from their PC)

Team members **do not run Playwright locally**. Each person opens the web dashboard in a browser; automation runs on the VPS worker.

| Step | Who | Action |
|------|-----|--------|
| 1 | Admin | Create member at **Management → Members**, assign permissions (checkout, accounts, etc.) |
| 2 | Admin | Deploy latest code: `powershell -File scripts\deploy-to-vps.ps1` |
| 3 | Member | Open `https://flipkart.flightpath.co.in/login` on their PC |
| 4 | Member | Import accounts/cards via CSV, configure checkout, click **Launch Order Run** |
| 5 | Member | Watch **Processing Orders**; submit manual OTP if APK unavailable |
| 6 | Phone | SMS OTP APK posts to VPS webhook (`OTP_WEBHOOK_SECRET`) |

**Multi-account runs:** Select multiple account emails + set **Repeat Count** — worker rotates accounts (`accounts[i % N]`) each iteration.

**Bulk orders:** **Import CSV** on Checkout page → `POST /api/order-runs/import` queues one run per row.

## Session Restore (storageState)

After a successful OTP login, `FlipkartCheckoutBot.saveSession()` persists Playwright `storageState` (cookies + localStorage) on the `Account` row. On the next run, `restoreSession()` loads it before `login()` checks whether the user is already authenticated.

| Step | Method | DB field |
|------|--------|----------|
| Load saved session | `restoreSession(account)` | `Account.storageState` |
| Skip OTP if logged in | `login()` → `isLoggedIn()` | — |
| Refresh session after OTP | `saveSession(accountId)` | `storageState`, `lastLoginAt`, `status: Active` |

Socket meta on restored login: `{ sessionRestored: true }` on `LoggingIn` status (no OTP session created).

### Manual verification (Issue #3)

**Prerequisites:** local stack running (`docker compose up -d postgres redis`, API with `--worker`, web on `:3000`), one Flipkart account with APK OTP webhook or manual OTP enabled.

1. **Baseline — no session:** In DB or Prisma Studio, set `Account.storageState` to `null` for the test account.
2. **First checkout run:** Create an order run from **Workspace → Checkout** linked to that account. Confirm worker status goes `LoggingIn` → OTP prompt (APK or manual) → `InCart`. After success, verify `Account.storageState` is non-null and `lastLoginAt` updated.
3. **Second run — session restore:** Create another order run with the **same account** (do not clear `storageState`). Confirm run reaches `InCart` **without** a new `OtpSession` row and socket shows `LoggingIn` with `sessionRestored: true`.
4. **Expired session:** Set `storageState` to `null` again (or use an account whose Flipkart session expired). Confirm OTP is required again and `storageState` is re-saved after login.
5. **repeatCount > 1:** Set `repeatCount: 2` on one run. Second iteration should reuse `storageState` saved by the first iteration (worker re-fetches account each loop).

## Testing Strategy

**Unit:** order create validation, ownerScope on linked accounts  
**Integration:** enqueue mock job with stubbed bot  
**E2E:** staging account smoke checkout (manual); session restore steps above

## Future Enhancements

- Separate worker container autoscaling
- Job priority queues
- Screenshot capture on failure
