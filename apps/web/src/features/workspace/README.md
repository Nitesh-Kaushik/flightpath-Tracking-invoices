# Workspace tab features (web UI)

Each sidebar tab has its own folder under `features/workspace/<tab>/`.
Route files in `app/workspace/<tab>/page.tsx` are thin re-exports only.

| Tab | Feature folder | API module |
|-----|----------------|------------|
| Flipkart Accounts | `accounts/` | `apps/api/src/modules/accounts/` |
| Coupons | `coupons/` | `apps/api/src/modules/coupons/` |
| SuperCoins & Wallet | `supercoins/` | `apps/api/src/modules/accounts/` (balances) |

Edit the feature folder for UI changes; edit the API module for backend changes.
