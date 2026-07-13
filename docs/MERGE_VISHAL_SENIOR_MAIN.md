# Vishal `senior-main` merge — operating notes

**Merged:** `origin/senior-main` (Vishal) → `main` via `merge/vishal-senior-into-main`  
**Kept from main:** desktop-agent local Chrome for EXE/VPS (`LOGIN_EXECUTION` / `shouldRunAutomationOnServer`)  
**Kept from Vishal:** Instamail OTP client, expanded checkout bot, Tracking Sync (See All Updates), bank offers, order Pending/Run flow

## Modes (unchanged contract)

| Mode | Data | Playwright |
|------|------|------------|
| `team\PULL-AND-RUN.bat` | Local Postgres | Same PC (API/worker inline or BullMQ) |
| EXE / production portal | VPS Postgres | Operator PC via `apps/desktop-agent` |

Admin sees all rows; Member sees `ownerId = self`. Exports/invoices download to the local PC only.

## Login / OTP — one flow, two OTP helpers (optimized, not duplicated bots)

| Feature | Login entry | OTP |
|---------|-------------|-----|
| Accounts Login / Gift / SuperCoin refresh | `runAutomation` → `loginFlipkartAccounts` | Inline Roundcube in same Chrome (`extractOtpFromWebmail`) |
| Checkout / Tracking Sync | `FlipkartCheckoutBot` / `FlipkartTrackingSyncBot` | `otpSessionManager` → SMS platform **+** `instamail-otp-client` (separate webmail Chrome) |

Do **not** add a third Flipkart login path. Balance scrape stays page-only after login (`FlipkartAccountBalanceScraper`).

## Desktop agent actions

`LOGIN` · `REFRESH_BALANCES` · `ADD_GIFT_CARD` · `CHECKOUT` · `TRACKING_SCRAPE` · `TRACKING_SYNC`

Checkout / tracking sync need `databaseUrl` in `%APPDATA%\FlipkartSuite\agent.json` (same DB as portal). Login/gift/SuperCoin use `/api/desktop/persist-account` only.

## Tracking tab

- **Run** → `POST /api/tracking/sync` → `TrackingSyncRun` + agent or BullMQ → `FlipkartTrackingSyncBot`
- Shallow scrape → `POST /api/tracking/scrape` → `TRACKING_SCRAPE` (legacy)

## Local verify checklist

1. `team\PULL-AND-RUN.bat` — create account, Login, Refresh status, SuperCoin refresh, Tracking Run, Checkout Run  
2. Confirm rows update in UI / DB  
3. EXE against VPS with agent running — same ops; portal reflects status  

## Draft PRs not merged

- `#32` / `#16` tracking Cursor drafts — superseded by Vishal `FlipkartTrackingSyncBot` + this merge  
- Do not merge those drafts on top without re-review (duplicate login UX)
