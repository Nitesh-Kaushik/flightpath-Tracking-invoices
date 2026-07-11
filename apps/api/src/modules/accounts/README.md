# Accounts Module (API)

**Team guide:** `apps/web/src/features/workspace/TEAM_GUIDE.md`  
**Updated:** after Ritik PR #31 — async login via `runAutomation`

Flipkart account management: CRUD, CSV import/export, batch login (max 30).

## Routes

| Method | Path | Purpose | UI tab |
|--------|------|---------|--------|
| GET | `/` | List accounts (passwords stripped) | Accounts |
| POST | `/` | Create account | Accounts |
| POST | `/import` | Bulk CSV import | Accounts |
| GET | `/import-template` | Download CSV template | Accounts |
| POST | `/login` | Start background login (`accountIds`, max 30) | Accounts |
| GET | `/balances` | List for SuperCoins & Wallet tab | SuperCoins |
| POST | `/refresh-balances` | Queue re-login + scrape for logged-in accounts | SuperCoins |

## POST `/login` behaviour (important)

1. Validates `accountIds` (1–30).
2. Starts `runAutomation({ action: LOGIN })` **without awaiting** (fire-and-forget).
3. Returns immediately: `{ message, started, missing? }`.
4. Playwright runs on the API process — browsers open **sequentially**.
5. OTP via **webmail**; on success saves `storageState` + SuperCoin/Wallet balances.

UI must show “Login started…” — not wait for per-account success in the same HTTP response.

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
| `automation-runner.ts` | Orchestrates LOGIN and ADD_GIFT_CARD |
| `flipkart-account-login.ts` | Sequential webmail OTP login; returns open `LoginSession` |
| `account-balance-scraper.ts` | Scrapes SuperCoin + wallet from an open page |
| `flipkart-giftcard-add.ts` | Adds gift cards (used by gift-cards module) |

## Web UI

| Folder | Role |
|--------|------|
| `features/workspace/accounts/` | Accounts tab |
| `features/workspace/supercoins/` | SuperCoins & Wallet tab |

Mounted at `/api/accounts` in `app.ts`.
