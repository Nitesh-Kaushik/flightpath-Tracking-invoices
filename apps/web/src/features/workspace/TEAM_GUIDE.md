# Team guide — Workspace tabs (Accounts, Coupons, SuperCoins, Gift Cards)

**Read this before asking the lead.** Updated after Ritik PR #31 (July 2026).

---

## 1. Which folder do I edit?

| Sidebar menu | URL | Edit UI here | Edit API here |
|--------------|-----|--------------|---------------|
| Flipkart Accounts | `/workspace/accounts` | `features/workspace/accounts/` | `apps/api/src/modules/accounts/` |
| Coupons | `/workspace/coupons` | `features/workspace/coupons/` | `apps/api/src/modules/coupons/` |
| SuperCoins & Wallet balance | `/workspace/supercoins` | `features/workspace/supercoins/` | `apps/api/src/modules/accounts/` (balances) |
| Cards | `/management/cards` | `app/management/cards/page.tsx` | `apps/api/src/modules/cards/` |
| Gift Cards | `/management/gift-cards` | `app/management/gift-cards/page.tsx` | `apps/api/src/modules/gift-cards/` |

**Rule:** `app/workspace/*/page.tsx` is only a thin re-export — do NOT put logic there.

---

## 2. Flipkart Accounts — how login works (Ritik update)

### Flow

1. User clicks **Login** / **Login All** / **Login Selected**.
2. UI calls `POST /api/accounts/login` with `{ accountIds: [...] }` (max **30**).
3. API returns **immediately** (`started: N`) — login runs in the **background** (fire-and-forget) so the HTTP request does not time out.
4. API calls `runAutomation({ action: LOGIN })` in `packages/automation/src/automation-runner.ts`.
5. Accounts are processed **one after another** (sequential), each in its **own Chrome window**.
6. OTP is taken from **webmail** (email inbox login with account password) — not SMS APK for this path.
7. On success:
   - `storageState` is saved on the Account row
   - SuperCoin + Wallet balances are scraped from the open browser page and saved
   - Browser **stays open** (close manually if needed)
8. UI alert says “Login started…” — refresh the Accounts / SuperCoins table later to see status and balances.

### Buttons

| Button | What it logs in |
|--------|-----------------|
| Row **Login** | That one account |
| **Login Selected** | All checked accounts (any page) |
| **Login All** | Accounts on the **current page only** (max 30) |

### Important: where does Chrome open?

| How you run the app | Where Chrome opens |
|---------------------|--------------------|
| **Local** `npm run dev -w @flipkart/api` on Windows with `HEADLESS=false` in `.env` | On **your PC** — visible Chrome window |
| **Production** https://flipkart.flightpath.co.in | Inside **VPS Docker** with `HEADLESS=true` — **no window on your laptop** |

The website **never** opens Chrome inside your browser tab. Login is server-side Playwright.

**If you click Login on production and expect a window on your PC — that will never happen.** Check Status / Last Login after 1–2 minutes, or open SuperCoins for balances.

**If Status stays Failed:** check VPS logs (`docker logs flipkart-api`) for OTP/webmail/Verify-button errors — login may have run but failed.

### Limits

| Limit | Value |
|-------|-------|
| Max ids per login request | 30 |
| Retries per account | **1** (`MAX_LOGIN_ATTEMPTS`) |
| Parallel browsers | **No** — sequential only |

---

## 3. SuperCoins & Wallet tab

Balances are scraped automatically **after a successful Accounts login**.

You can also click **Refresh balances** on this tab:

1. Requires `storageState` (account must have logged in at least once).
2. Worker runs `runAutomation(LOGIN)` again → re-login + scrape (heavier than old session-only scrape).
3. Needs Redis + API with `--worker`.

**Session column:** `Logged in` = storageState exists.

---

## 4. Gift Cards (Ritik)

1. Select Flipkart **account** (search box).
2. Checkbox gift cards → **Run**.
3. Calls `POST /api/gift-cards/run-automation` → `runAutomation(ADD_GIFT_CARD)`:
   - login account → add cards on Flipkart → scrape balances.

---

## 5. Coupons tab

- Promo codes mapped to account email only.
- SuperCoins are **not** on this tab.

CSV: `coupon`, `account` (email).

---

## 5. CSV import (Accounts)

Columns: `email`, `domain_email`, `gmail`, `mobile`, `otp_key`, `password`, `account_type`, `url`, `proxy_url`, `manual_otp`

**Type column (auto if `account_type` missing):**

| Detected from | Type shown |
|---------------|------------|
| `@gmail.com` / `@googlemail.com` / google URL | **Gmail** |
| Gmail + `domain_email` / redirect pattern | **Gmail Redirect** |
| Custom domain email (or former “Webmail”) | **Domain Main** |
| `@rediffmail.com` / rediff URL | **Rediff** |

Explicit CSV values: `gmail`, `gmail_redirect`, `domain_main`, `rediff`

Sample: `docs/samples/sample_accounts.csv`

---

## 7. Local dev checklist

```powershell
cd flipkart-automation-suite
git pull origin main
docker compose up -d postgres redis
npm ci
npm run build -w @flipkart/database

# Terminal 1 — API + worker (login + gift cards + balance refresh)
npm run dev -w @flipkart/api -- --worker

# Terminal 2 — Web UI
npm run dev -w @flipkart/web
```

Open http://localhost:3000 — `admin@flipkart-suite.local` / `Admin@12345`

---

## 8. Git workflow

- Branch: `feature/T00X-short-description`
- Commit: `T00X: What you did`
- `team\PUSH.bat` → PR → assign @virrdhiman
- Never push to `main`

---

## 9. File map

### Accounts UI

```
features/workspace/accounts/
  types.ts, use-accounts-page.ts, AccountsPageView.tsx
  AccountsToolbar.tsx, AccountsTable.tsx, AccountCreateModal.tsx
```

### Automation (shared)

```
packages/automation/src/
  automation-runner.ts        — LOGIN + ADD_GIFT_CARD orchestrator
  flipkart-account-login.ts   — sequential webmail OTP login
  account-balance-scraper.ts  — scrape from open Playwright page
  flipkart-giftcard-add.ts    — add gift cards on Flipkart
```
