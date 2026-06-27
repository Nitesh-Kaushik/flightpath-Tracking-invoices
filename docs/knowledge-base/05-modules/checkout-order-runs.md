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
| GET | `/api/order-runs` | processingOrders |
| POST | `/api/order-runs/:id/retry` | processingOrders |
| POST | `/api/order-runs/:id/otp/manual` | processingOrders |

## FlipkartCheckoutBot — Function Reference

| Method | Parameters | Returns | Errors |
|--------|------------|---------|--------|
| `execute(ctx)` | OrderRunContext | void | Sets Failed status |
| `login(ctx)` | account, coupon | void | CaptchaBlocked, OTP timeout |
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

- First linked account in `OrderRunAccount` used for login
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

## Testing Strategy

**Unit:** order create validation, ownerScope on linked accounts  
**Integration:** enqueue mock job with stubbed bot  
**E2E:** staging account smoke checkout (manual)

## Future Enhancements

- Separate worker container autoscaling
- Job priority queues
- Screenshot capture on failure
