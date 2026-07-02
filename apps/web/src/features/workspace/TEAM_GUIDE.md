# Team guide — Workspace tabs (Accounts, Coupons, SuperCoins)

**Read this before asking the lead.** Answers to the most common questions.

---

## 1. Which folder do I edit?

| Sidebar menu | URL | Edit UI here | Edit API here |
|--------------|-----|--------------|---------------|
| Flipkart Accounts | `/workspace/accounts` | `features/workspace/accounts/` | `apps/api/src/modules/accounts/` |
| Coupons | `/workspace/coupons` | `features/workspace/coupons/` | `apps/api/src/modules/coupons/` |
| SuperCoins & Wallet balance | `/workspace/supercoins` | `features/workspace/supercoins/` | `apps/api/src/modules/accounts/` (balances) |

**Rule:** `app/workspace/*/page.tsx` is only 3 lines — do NOT put logic there. Edit the matching `features/workspace/<tab>/` folder.

---

## 2. Flipkart Accounts tab — how login works

1. User clicks **Login** / **Login All** / **Login Selected** in the UI.
2. UI calls `POST /api/accounts/login` with `{ accountIds: [...] }` (max **30** ids).
3. API runs Playwright in `packages/automation/src/flipkart-account-login.ts`.
4. Each account gets its **own Chrome profile** in `%TEMP%/flipkart-login-profiles/<accountId>`.
5. OTP comes from **SMS OTP Platform / APK** (`otpSessionManager`).
6. On success, **storageState** (cookies/session) is saved on the `Account` row in Postgres.
7. That saved session is used later for **SuperCoins & Wallet** scrape and **checkout**.

**If login fails:** check Chrome installed, API running, OTP APK forwarding, captcha in browser window.

---

## 3. SuperCoins & Wallet tab — why balances are empty

Balances are **NOT typed manually**. They are scraped from Flipkart after login.

**Required order:**
1. Go to **Flipkart Accounts** tab → **Login** the account(s) first.
2. Go to **SuperCoins & Wallet balance** tab → **Refresh balances**.
3. Wait for background worker (API must run with `--worker` flag locally).

**Session column:**
- `Logged in` = storageState exists → refresh will work.
- `Not logged in` = go back to Accounts tab and login first.

---

## 4. Coupons tab

- Only **promo codes** mapped to account email.
- SuperCoins were **removed** from this tab (they live on SuperCoins & Wallet tab).
- Import CSV columns: `coupon`, `account` (email).

---

## 5. CSV import (Accounts)

Download **CSV Template** button → fill rows → **Import CSV**.

Columns: `email`, `domain_email`, `gmail`, `mobile`, `otp_key`, `password`, `account_type`, `url`, `proxy_url`, `manual_otp`

Sample file: `docs/samples/sample_accounts.csv`

---

## 6. Limits (do not change without lead approval)

| Limit | Value | Where enforced |
|-------|-------|----------------|
| Accounts per page | 30 | `ACCOUNTS_PAGE_SIZE` in types.ts |
| Login batch size | 30 | API `LoginAccountsSchema`, automation `MAX_BATCH_SIZE` |
| Retry attempts | 3 | `retry.ts`, `flipkart-account-login.ts`, `retry-fetch.ts` |

---

## 7. Local dev checklist

```powershell
cd flipkart-automation-suite
docker compose up -d postgres redis   # Redis 5+ required for worker
npm ci
npm run build -w @flipkart/database

# Terminal 1 — API + worker (needed for balance refresh)
npm run dev -w @flipkart/api -- --worker

# Terminal 2 — Web UI
npm run dev -w @flipkart/web
```

Open http://localhost:3000 — login `admin@flipkart-suite.local` / `Admin@12345`

---

## 8. Git workflow

- Branch from `main`: e.g. `feature/accounts-tab-crud`
- Never push to `main` directly — use `team/PUSH.bat` or open PR
- Assign reviewer: @virrdhiman

---

## 9. File map (Accounts feature)

```
features/workspace/accounts/
  types.ts              — TypeScript types + PAGE_SIZE constant
  use-accounts-page.ts  — All state + API calls (load, import, login, delete)
  AccountsPageView.tsx  — Layout: header + toolbar + table + pagination
  AccountsToolbar.tsx   — CSV template, import, export, Login All/Selected buttons
  AccountsTable.tsx     — Checkbox column + row Login button
  AccountCreateModal.tsx — "New Account" form
  index.ts              — Exports for route page
```

API layer (same feature, backend):

```
apps/api/src/modules/accounts/
  accounts.routes.ts     — URL → controller mapping
  accounts.controller.ts — HTTP in/out only
  accounts.service.ts    — Business rules
  accounts.repository.ts — Database queries
  accounts.validators.ts — Request body validation (Zod)
```

Automation (Playwright):

```
packages/automation/src/
  flipkart-account-login.ts   — Login button flow
  account-balance-scraper.ts  — SuperCoin + wallet scrape
  retry.ts                    — 3-attempt retry helper
```
