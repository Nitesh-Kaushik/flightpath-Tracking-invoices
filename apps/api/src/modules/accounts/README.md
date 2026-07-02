# Accounts Module

Flipkart account management: CRUD, CSV import/export, batch login (max 30 per page).

## Routes (`accounts.routes.ts`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | List accounts (passwords stripped) |
| POST | `/` | Create account |
| POST | `/import` | Bulk CSV import |
| GET | `/import-template` | Download CSV template |
| POST | `/login` | Playwright login batch (`accountIds`, max 30) |
| GET | `/balances` | List for SuperCoins & Wallet tab |
| POST | `/refresh-balances` | Queue scrape for logged-in accounts |

## Files

| File | Role |
|------|------|
| `accounts.validators.ts` | Zod schemas (login max 30, refresh optional ids) |
| `accounts.repository.ts` | Prisma queries |
| `accounts.service.ts` | Business logic |
| `accounts.controller.ts` | HTTP handlers |
| `accounts.routes.ts` | Express router |

## Automation (packages/automation)

- `flipkart-account-login.ts` — login from Accounts tab; saves `storageState`
- `account-balance-scraper.ts` — SuperCoin + wallet scrape using saved session

## UI (apps/web)

`features/workspace/accounts/` — one file per concern (types, hook, toolbar, table, modal, view).

Mounted at `/api/accounts`.
