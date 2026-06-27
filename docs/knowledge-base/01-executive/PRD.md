# Product Requirements Document (PRD)

## 1. Product vision

A unified operations platform for Flipkart commerce automation — from account onboarding through checkout, tracking, returns, and invoice reconciliation.

## 2. User personas

| Persona | Goals | Key features |
|---------|-------|--------------|
| **Super Admin** | Platform control, tenants, SMS APK, member lifecycle | All modules, tenant CRUD, delete members |
| **Admin** | Oversee all operators and orders | All data, member management (no tenant/smsApk) |
| **Member** | Execute daily buying tasks | Scoped modules, own records only |
| **DevOps** | Deploy, monitor, recover | Docker, scripts, runbooks |

## 3. Functional requirements

### 3.1 Authentication & account settings

| ID | Requirement | Status |
|----|-------------|--------|
| FR-AUTH-1 | Email/password login with JWT + refresh | ✅ |
| FR-AUTH-2 | OTP platform fallback login for configured admins | ✅ |
| FR-AUTH-3 | Change login email/password in UI (current password required) | ✅ |
| FR-AUTH-4 | Session restore on login page | ✅ |

### 3.2 Workspace modules

| Module | Requirements | Status |
|--------|--------------|--------|
| Accounts | CRUD, import/export, OTP key sync, proxy, supercoins | ✅ |
| Coupons | Per-account coupons, SuperCoin display, worker refresh | ✅ |
| Checkout | Product URL, payment type, address, account/card/gift pickers | ✅ |
| Processing | Live status, retry failed runs, concurrency setting | ✅ |
| Tracking | Recent/fast/merged views, export, return/refund | ✅ |
| Invoice orders | List parsed invoice records | ✅ |
| SMS APK | OTP platform status proxy | ✅ |

### 3.3 Management modules

| Module | Requirements | Status |
|--------|--------------|--------|
| Members | Create with role, permissions, toggle active | ✅ |
| Cards / Gift cards | Encrypted storage, import/export | ✅ |
| Invoices | PDF upload parse | ✅ |
| Inventory | SKU ledger, import/export | ✅ |
| Tenants | Super-admin CRUD | ✅ |

### 3.4 Automation

| ID | Requirement | Status |
|----|-------------|--------|
| FR-AUTO-1 | Playwright checkout pipeline with OTP | ✅ |
| FR-AUTO-2 | BullMQ job queue with configurable concurrency | ✅ |
| FR-AUTO-3 | SuperCoin balance scraper worker | ✅ |
| FR-AUTO-4 | Real-time status via Socket.io | ✅ |

## 4. Non-functional requirements

| ID | Category | Target |
|----|----------|--------|
| NFR-1 | Availability | 99% during business hours (single VPS) |
| NFR-2 | API latency (CRUD) | <500ms p95 |
| NFR-3 | Checkout job | Async; status streamed |
| NFR-4 | Security | TLS, JWT, encrypted secrets at rest |
| NFR-5 | Audit | `AuditLog` model (extend usage as needed) |
| NFR-6 | Onboarding | New dev productive in 2 hours via KB |

## 5. UI/UX requirements

- Persistent sidebar with permission-filtered navigation
- Dark theme CSS variables (`--surface`, `--border`, `--bg`)
- CRUD tables with import/export on data modules
- Dashboard: live order runs + notifications (Socket.io)

## 6. Integration requirements

| System | Protocol | Purpose |
|--------|----------|---------|
| SMS OTP Platform | HTTPS REST | OTP key sync, admin login fallback |
| Android SMS APK | Webhook POST | OTP delivery |
| PostgreSQL | Prisma | Primary datastore |
| Redis | BullMQ | Job queue |

## 7. Release phases

| Phase | Deliverables |
|-------|--------------|
| A | CSV/Excel field parity, RBAC, data isolation |
| B | SuperCoin worker, encryption, inventory, returns, tenants |
| C | Full tenant isolation, desktop client (planned) |

## 8. Acceptance tests (smoke)

1. Login as super-admin → dashboard loads
2. Create member → member sees only own accounts
3. Import accounts CSV → table matches columns
4. Submit checkout → job queued → status updates
5. Change password in settings → re-login with new credentials
6. Deploy to VPS → health 200, inventory page loads
