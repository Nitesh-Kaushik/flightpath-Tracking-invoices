# Team Task Register (T001–T014)

**Repo:** https://github.com/FlightPath-Infogain/flipkart-automation-suite  
**Production:** https://flipkart.flightpath.co.in  
**Lead:** [@virrdhiman](https://github.com/virrdhiman) — merge PRs + VPS deploy only

Everyone: read `apps/web/src/features/workspace/TEAM_GUIDE.md` before editing workspace tabs.

---

## Git workflow (all tasks)

```powershell
git checkout main
git pull origin main
git checkout -b feature/T00X-short-description
# edit ONLY your module folders (see table below)
npm run build
team\PUSH.bat
# Open PR → assign @virrdhiman → link issue: Closes #NN
```

**Rules:** Node 20 only · never push to `main` · never commit `.env` · reject PRs that delete `apps/web/**/page.tsx`

---

## Task matrix

| ID | GitHub Issue | Owner | Module | URL | Status |
|----|--------------|-------|--------|-----|--------|
| T001 | [#17](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/17) ✅ | Ritik | Flipkart Accounts | `/workspace/accounts` | **COMPLETED** — PR #31, closed |
| T002 | [#18](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/18) | Vishal | Checkout | `/workspace/checkout` | In progress |
| T003 | [#19](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/19) | Vishal | Processing Orders | `/workspace/processing` | Basic UI |
| T004 | [#20](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/20) | Garima | Offers | *(new — extend checkout)* | Not started |
| T005 | [#21](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/21) | Nitesh | Order Tracking | `/workspace/tracking` | Basic |
| T006 | [#22](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/22) | Nitesh | Invoices | `/management/invoices` + `/workspace/invoice-orders` | Basic |
| T007 | [#23](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/23) | Nitesh | Architecture | `docs/`, `knowledge-base/` | Ongoing |
| T008 | [#24](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/24) | Nitesh | Leadership | GitHub / sprint | Ongoing |
| T009 | [#25](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/25) ✅ | Ritik | Cards | `/management/cards` | **COMPLETED** — PR #31, closed |
| T010 | [#26](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/26) ✅ | Ritik | Gift Cards | `/management/gift-cards` | **COMPLETED** — PR #31, closed |
| T011 | [#27](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/27) ✅ | Ritik | Coupons | `/workspace/coupons` | **COMPLETED** — closed |
| T012 | [#28](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/28) ✅ | Ritik | Wallet | `/workspace/supercoins` | **COMPLETED** — PR #31, closed |
| T013 | [#29](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/29) ✅ | Ritik | Super Coins | `/workspace/supercoins` | **COMPLETED** — PR #31, closed |
| T014 | [#30](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/30) | Garima | Optimisation & stock check | `/management/inventory` | Basic |

### Ritik completed (2026-07-11)

| Task | Issue | PR / notes |
|------|-------|------------|
| T001 Accounts login | #17 closed | [PR #31](https://github.com/FlightPath-Infogain/flipkart-automation-suite/pull/31) |
| T009 Cards | #25 closed | PR #31 bank dropdown |
| T010 Gift Cards | #26 closed | PR #31 Run automation |
| T011 Coupons | #27 closed | Promo codes tab (maintain only) |
| T012 Wallet | #28 closed | PR #31 scrape after login |
| T013 Super Coins | #29 closed | PR #31 scrape + refresh worker |

Legacy closed: [#4](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/4), [#1](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/1), [#5](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/5)

---

## Code paths (where to edit)

### Ritik — T001, T009–T013

| ID | UI | API | Automation |
|----|----|-----|------------|
| T001 | `features/workspace/accounts/` | `modules/accounts/` | `flipkart-account-login.ts` |
| T009 | `app/management/cards/page.tsx` | `modules/cards/` | — |
| T010 | `app/management/gift-cards/page.tsx` | `modules/gift-cards/` | `flipkart-giftcard-add.ts` |
| T011 | `features/workspace/coupons/` | `modules/coupons/` | — |
| T012 | `features/workspace/supercoins/` | `modules/accounts/` (`/balances`) | `account-balance-scraper.ts` |
| T013 | `features/workspace/supercoins/` | `modules/accounts/` (`/refresh-balances`) | `worker.ts` supercoin queue |

**T012 + T013:** Same sidebar tab. Login on Accounts first, then Refresh balances.

### Vishal — T002, T003

| ID | UI | API | Automation |
|----|----|-----|------------|
| T002 | `app/workspace/checkout/page.tsx` | `modules/order-runs/` | `flipkart-checkout-bot.ts`, `otp-session-manager.ts` |
| T003 | `app/workspace/processing/page.tsx` | `modules/order-runs/` | `worker.ts` order-runs |

### Garima — T004, T014

| ID | UI | API | Automation |
|----|----|-----|------------|
| T004 | New `features/workspace/offers/` or checkout form | `modules/coupons/` + `order-runs/` | `flipkart-checkout-bot.ts` → `applyOffers()` |
| T014 | `app/management/inventory/page.tsx` | `modules/inventory/` | — |

### Nitesh — T005–T008

| ID | UI | API | Automation / docs |
|----|----|-----|-------------------|
| T005 | `app/workspace/tracking/page.tsx` | `modules/tracking/` | `tracking-scraper.ts` |
| T006 | `app/management/invoices/page.tsx`, `app/workspace/invoice-orders/page.tsx` | `modules/invoices/` | `invoice-parser.ts` |
| T007 | — | — | `docs/knowledge-base/`, `ARCHITECTURE.md`, Prisma *(lead merges schema)* |
| T008 | — | — | Sprint board, PR review, dependency order |

---

## Dependencies

```
T001 Accounts login ──┬──► T012 Wallet / T013 SuperCoins
                      └──► T002 Checkout
T011 Coupons ─────────────► T004 Offers ──► T002 Checkout
T009 Cards ────────────────► T002 Checkout
T010 Gift Cards ───────────► T002 Checkout
T014 Inventory/stock ──────► T002 Checkout (qty rules)
T002 Checkout ─────────────► T003 Processing
T002 Checkout ─────────────► T005 Tracking ──► T006 Invoices
```

---

## Legacy issues (superseded)

| Old issue | Replaced by | Notes |
|-----------|-------------|-------|
| #4 R0 Accounts | **T001** | Largely complete — close when verified |
| #1 V1 SuperCoin | **T013** | Worker hardening |
| #2 V2 tracking-sync | **T005** | Reassigned to Nitesh |
| #3 V3 Checkout | **T002** | Vishal |
| #5 R3 SuperCoin on coupons | **T011 + T013** | SuperCoins moved to own tab |

---

## Lead checklist (merge + deploy)

1. Open [Pull Requests](https://github.com/FlightPath-Infogain/flipkart-automation-suite/pulls)
2. Verify CI green + no mass file deletions
3. Merge to `main`
4. `git pull origin main`
5. `powershell -File scripts\deploy-to-vps.ps1`
6. Tell team: `git pull origin main`
