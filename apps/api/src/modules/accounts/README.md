# Accounts Module (API)

**Team guide (read first):** `apps/web/src/features/workspace/TEAM_GUIDE.md`

Flipkart account management: CRUD, CSV import/export, batch login (max 30 per page).

## Routes (`accounts.routes.ts`)

| Method | Path | Purpose | UI tab |
|--------|------|---------|--------|
| GET | `/` | List accounts (passwords stripped) | Accounts |
| POST | `/` | Create account | Accounts |
| POST | `/import` | Bulk CSV import | Accounts |
| GET | `/import-template` | Download CSV template | Accounts |
| POST | `/login` | Playwright login batch (`accountIds`, max 30) | Accounts |
| GET | `/balances` | List for SuperCoins & Wallet tab | SuperCoins |
| POST | `/refresh-balances` | Queue scrape for logged-in accounts | SuperCoins |

## Which file to edit

| Change | File |
|--------|------|
| New URL / method | `accounts.routes.ts` |
| Validate request body | `accounts.validators.ts` |
| Business rules | `accounts.service.ts` |
| Database query | `accounts.repository.ts` |
| HTTP handler only | `accounts.controller.ts` |

## Automation (`packages/automation`)

| File | Role |
|------|------|
| `flipkart-account-login.ts` | Login from Accounts tab; saves `storageState` |
| `account-balance-scraper.ts` | SuperCoin + wallet scrape using saved session |
| `retry.ts` | 3-attempt retry helper |

## Web UI (`apps/web`)

| Folder | Role |
|--------|------|
| `features/workspace/accounts/` | Accounts tab UI |
| `features/workspace/supercoins/` | SuperCoins & Wallet tab UI |

Mounted at `/api/accounts` in `app.ts`.
