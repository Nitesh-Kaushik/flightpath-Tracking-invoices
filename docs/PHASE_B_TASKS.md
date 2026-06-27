# Phase B — Enterprise Backlog

**Goal:** SuperCoin automation, password encryption, inventory ledger, return/refund tracking, and multi-tenant foundation.

**Prerequisite:** [Phase A complete](./PHASE_A_TASKS.md)

---

## Task checklist

### B1 — SuperCoin BullMQ worker + Playwright scraper

| # | Task | Status |
|---|------|--------|
| B1.1 | `FlipkartSuperCoinScraper` in `@flipkart/automation` | ✅ |
| B1.2 | `supercoin-refresh` BullMQ queue + worker | ✅ |
| B1.3 | Coupons "Fetch SuperCoins" enqueues jobs (not timestamp-only) | ✅ |
| B1.4 | Requires Redis + `--worker` process on VPS | ⚠️ deploy |

**Env:** `REDIS_URL`, `ACCOUNT_PASSWORD_KEY` (32-byte hex for AES)

### B2 — Account password encryption at rest

| # | Task | Status |
|---|------|--------|
| B2.1 | `passwordEnc` column (AES-256-GCM) on `Account` | ✅ |
| B2.2 | Encrypt on create/update/import; strip from API responses | ✅ |
| B2.3 | Legacy `password` plaintext migrated on next save | ✅ |

### B3 — Inventory module

| # | Task | Status |
|---|------|--------|
| B3.1 | `InventoryItem` model (sku, purchased/assigned/returned qty) | ✅ |
| B3.2 | CRUD + import/export API (`/api/inventory`) | ✅ |
| B3.3 | Management UI `/management/inventory` | ✅ |
| B3.4 | `inventory` permission flag (admin default on) | ✅ |

### B4 — Return / refund on tracking

| # | Task | Status |
|---|------|--------|
| B4.1 | `returnStatus`, `refundStatus`, `returnNotes` on `TrackingEntry` | ✅ |
| B4.2 | `PATCH /api/tracking/:id/return-refund` | ✅ |
| B4.3 | Export columns in master tracking report | ✅ |
| B4.4 | Tracking UI dropdowns for return/refund | ✅ |

### B5 — Multi-tenant `Tenant` model

| # | Task | Status |
|---|------|--------|
| B5.1 | `Tenant` model + optional `User.tenantId` | ✅ |
| B5.2 | CRUD API (`/api/tenants`, super-admin only write) | ✅ |
| B5.3 | Management UI `/management/tenants` | ✅ |
| B5.4 | `tenants` permission (super-admin only) | ✅ |
| B5.5 | Full tenant data isolation across all modules | ⏭️ Phase C |

---

## Deploy notes

1. `npx prisma db push` (or migrate) on VPS Postgres
2. Set `ACCOUNT_PASSWORD_KEY` in production `.env`
3. Run API with worker: `node dist/index.js --worker` (or PM2 ecosystem entry)
4. Ensure Redis is running for SuperCoin jobs

---

## Verification

- [ ] Create inventory SKU, import CSV, export XLSX
- [ ] Super-admin creates tenant; cannot delete tenant with users
- [ ] Tracking row: change return/refund status, re-export report
- [ ] Add account with password → DB has `passwordEnc`, API hides password
- [ ] Coupons → Fetch SuperCoins → worker logs job → balance updates
