# Module: Coupons & SuperCoins

## Business Purpose
Track per-account coupon codes and SuperCoin balances for checkout offer application.

## APIs
`/api/coupons` CRUD, import/export; `POST /api/coupons/refresh-supercoins` enqueues BullMQ jobs

## Key files
- `apps/api/src/routes/coupons.ts`
- `apps/api/src/queues/supercoin-queue.ts`
- `packages/automation/src/supercoin-scraper.ts`

## Flowchart — SuperCoin refresh

```mermaid
flowchart TD
    A[User clicks Fetch SuperCoins] --> B[POST refresh-supercoins]
    B --> C[enqueueSupercoinRefresh]
    C --> D[supercoin-refresh worker]
    D --> E[FlipkartSuperCoinScraper]
    E --> F[Update account.superCoinBalance]
```

## Dependencies
Redis, worker process, Playwright, account with valid session/OTP path

## Troubleshooting
| Issue | Fix |
|-------|-----|
| Balance not updating | Check worker logs; Redis up |
| Scraper returns 0 | Login/session expired on account |

## Testing
Mock queue in integration tests; manual smoke with test account
