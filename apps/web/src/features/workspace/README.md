# Workspace tab features (web UI)

**Start here:** [TEAM_GUIDE.md](./TEAM_GUIDE.md) — answers common team questions without bothering the lead.

Each sidebar tab has its own folder under `features/workspace/<tab>/`.
Route files in `app/workspace/<tab>/page.tsx` are thin re-exports only — **do not put logic there**.

| Tab | Feature folder | API module |
|-----|----------------|------------|
| Flipkart Accounts | `accounts/` | `apps/api/src/modules/accounts/` |
| Coupons | `coupons/` | `apps/api/src/modules/coupons/` |
| SuperCoins & Wallet | `supercoins/` | `apps/api/src/modules/accounts/` (balances endpoints) |

## Daily workflow order

1. **Accounts** — import CSV, Login All/Selected
2. **Coupons** — import promo codes (optional)
3. **SuperCoins** — Refresh balances (only after step 1 login)

Edit the feature folder for UI changes; edit the API module for backend changes.
