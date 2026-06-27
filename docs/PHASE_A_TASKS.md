# Phase A — Excel / Screenshot Field Parity

**Goal:** Close all gaps between reference workflow assets (`docs/reference/workflow-assets/`) and the Flipkart Suite UI/API **before** inventory ledger, returns/refunds, or multi-tenant work.

**Reference:** [FIELD_MAPPING_GAP_ANALYSIS.md](./FIELD_MAPPING_GAP_ANALYSIS.md)  
**Samples:** [docs/samples/](./samples/)

---

## Scope

| In Phase A | Out of scope (Phase B+) |
|------------|-------------------------|
| CSV/XLSX column import + export parity | Inventory qty ledger |
| UI tables/forms show all user-facing fields | Multi-tenant `Tenant` model |
| Checkout picks accounts/cards/gift cards from DB | SuperCoin Playwright scraper worker |
| Master tracking export + richer tracking table | Password encryption at rest |
| RBAC + per-member data isolation | Returns/refunds module |
| SuperCoin display + manual/import balance | Financial ledger |

---

## Task checklist

### A1 — Accounts (`sample_accounts.csv`)

| # | Task | Layer | Status |
|---|------|-------|--------|
| A1.1 | Import `email`, `domain_email`, `gmail`, `mobile`, `otp_key`, `password`, `account_type`, `url`, `manual_otp` | API | ✅ |
| A1.2 | Import/export `proxy_url` | API + UI | ✅ |
| A1.3 | Import `super_coin_balance` (optional) | API | ✅ |
| A1.4 | Table columns: domain, gmail, mobile, OTP key, URL, proxy, supercoins, last login | UI | ✅ |
| A1.5 | Create form: domain email, gmail, proxy | UI | ✅ |
| A1.6 | Sync OTP keys from SMS platform | API + UI | ✅ |
| A1.7 | `storageState` (Playwright session JSON) | Internal only | ⏭️ Phase B |

### A2 — Coupons & SuperCoins (`flipkart-sample-coupons.csv`)

| # | Task | Layer | Status |
|---|------|-------|--------|
| A2.1 | Import `coupon` + `account` email FK | API | ✅ |
| A2.2 | Show SuperCoin balance per coupon row | UI | ✅ |
| A2.3 | Export includes `super_coins` column | API | ✅ |
| A2.4 | Fetch SuperCoins button updates `superCoinUpdatedAt` + reload | API + UI | ✅ |
| A2.5 | Automated balance scrape via worker | Worker | ⏭️ Phase B |

### A3 — Cards (`cards_sample.csv` / `.xlsx`)

| # | Task | Layer | Status |
|---|------|-------|--------|
| A3.1 | All 9 CSV columns import/export | API | ✅ |
| A3.2 | Create form: corp ID, employee ID, card password | UI | ✅ |
| A3.3 | Table shows bank, name, type, masked PAN, mobile | UI | ✅ |

### A4 — Gift cards (`sample_gifts.csv` / `.xlsx`)

| # | Task | Layer | Status |
|---|------|-------|--------|
| A4.1 | Import `gift_card_no`, `gift_card_password` (+ `password` alias) | API | ✅ |
| A4.2 | Optional `balance` on import/create | API + UI | ✅ |
| A4.3 | Balance column in table | UI | ✅ |

### A5 — Checkout (`sample_orders.csv`)

| # | Task | Layer | Status |
|---|------|-------|--------|
| A5.1 | All order + address fields in form | UI | ✅ |
| A5.2 | Account picker from loaded accounts | UI | ✅ |
| A5.3 | Card / gift card dropdown when payment type selected | UI | ✅ |
| A5.4 | SuperCoin + 1-coin promo toggles | UI | ✅ |

### A6 — Processing orders

| # | Task | Layer | Status |
|---|------|-------|--------|
| A6.1 | Show product URL, Flipkart order ID, error message | UI | ✅ |
| A6.2 | Retry failed run | API + UI | ✅ |
| A6.3 | Concurrency control | UI | ✅ |

### A7 — Tracking (screenshot master report)

| # | Task | Layer | Status |
|---|------|-------|--------|
| A7.1 | Recent / Fast / Merged tabs | UI | ✅ |
| A7.2 | Table: order ID, status, pincode, GST, delivery OTP, tracking ID, product, amount, account | UI | ✅ |
| A7.3 | `GET /api/tracking/export` master Excel | API | ✅ |

### A8 — Invoices

| # | Task | Layer | Status |
|---|------|-------|--------|
| A8.1 | PDF parse → `InvoiceRecord` | API | ✅ |
| A8.2 | Table: order ID, invoice no, total, GST, tracking ID, address | UI | ✅ |
| A8.3 | Download selected as CSV | UI | ✅ |

### A9 — RBAC (prerequisite for member isolation)

| # | Task | Status |
|---|------|--------|
| A9.1 | SUPER_ADMIN / ADMIN / MEMBER roles | ✅ |
| A9.2 | `ownerId` on all workspace records | ✅ |
| A9.3 | Members see only own data; admins see all | ✅ |

---

## Verification script (manual)

1. Log in as **super-admin** (`admin@flipkart-suite.local`).
2. Import `docs/samples/sample_accounts.csv` → confirm all columns visible.
3. Import `docs/samples/flipkart-sample-coupons.csv` → SuperCoins column shows.
4. Import `docs/samples/cards_sample.csv` and `sample_gifts.csv`.
5. **Checkout** → pick accounts/cards from dropdowns → launch run.
6. **Processing** → see run status; retry if failed.
7. **Tracking** → merged view + export master report.
8. Create a **member** with limited perms → confirm they only see their own imports.

---

## After Phase A → Phase B backlog

1. `supercoin-refresh` BullMQ worker + Playwright scraper
2. Account password AES encryption at rest
3. Inventory module (purchased / assigned / returned qty)
4. Return/refund statuses on `TrackingEntry`
5. Multi-tenant `Tenant` + client billing
