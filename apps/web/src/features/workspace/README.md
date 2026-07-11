# Workspace tab features (web UI)

**Start here:** [TEAM_GUIDE.md](./TEAM_GUIDE.md) — updated for Ritik PR #31 (async login, gift cards, balance scrape).

Each sidebar tab has its own folder under `features/workspace/<tab>/`.
Route files in `app/workspace/<tab>/page.tsx` are thin re-exports only — **do not put logic there**.

| Tab | Feature folder | API module |
|-----|----------------|------------|
| Flipkart Accounts | `accounts/` | `apps/api/src/modules/accounts/` |
| Coupons | `coupons/` | `apps/api/src/modules/coupons/` |
| SuperCoins & Wallet | `supercoins/` | `apps/api/src/modules/accounts/` (balances) |
| Gift Cards (management) | `app/management/gift-cards/` | `apps/api/src/modules/gift-cards/` |

## Daily workflow order

1. **Accounts** — Login (async; browsers open on API machine)
2. **Gift Cards** — optional Run automation with selected account
3. **SuperCoins** — balances often already filled after login; Refresh re-logins + scrapes
4. **Coupons** — import promo codes (optional)

Edit the feature folder for UI changes; edit the API module for backend changes.
