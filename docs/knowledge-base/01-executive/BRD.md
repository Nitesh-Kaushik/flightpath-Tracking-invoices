# Business Requirements Document (BRD)

## Document control

| Field | Value |
|-------|-------|
| Product | Commerce Automation Platform (Flipkart Suite) |
| Version | 1.0 |
| Status | Approved for Phase A + B |

## 1. Business context

Organizations running high-volume Flipkart commerce need to coordinate multiple buyer accounts, payment instruments, coupons, SuperCoins, OTP verification, order tracking, returns, and invoice reconciliation. Manual browser work does not scale and introduces compliance and error risk.

## 2. Business objectives

| ID | Objective | Success metric |
|----|-----------|----------------|
| BO-1 | Reduce manual checkout time per order | ≥70% reduction vs manual |
| BO-2 | Centralize account & payment data | Single dashboard for all operators |
| BO-3 | Enforce operator data isolation | Members cannot view peers' records |
| BO-4 | Automate OTP capture | <30s OTP-to-checkout latency |
| BO-5 | Produce audit-ready exports | CSV/XLSX parity with legacy Excel workflow |
| BO-6 | Support multi-client operations (future) | Tenant model foundation |

## 3. Stakeholders

| Role | Interest |
|------|----------|
| Operations manager | Throughput, visibility, member management |
| Buyer / operator | Fast checkout, tracking, coupons |
| Finance | Invoices, GST fields, export reports |
| Platform admin | Security, deploy, backup |
| Engineering | Maintainable monorepo, queue-based automation |

## 4. Scope

### In scope (delivered)

- Multi-account Flipkart automation (checkout bot)
- Admin dashboard (Next.js)
- REST API + real-time status (Socket.io)
- SMS OTP forwarding (APK + webhook + external OTP platform)
- RBAC: Super Admin, Admin, Member
- CRUD + import/export: accounts, cards, gift cards, coupons
- Order processing queue (BullMQ)
- Tracking (internal, fast-track, merged) + return/refund status
- Invoice PDF parsing
- Inventory SKU ledger (Phase B)
- Tenant registry foundation (Phase B)
- SuperCoin scrape worker (Phase B)
- Account credential self-service (email/password change)

### Out of scope (current)

- Full tenant data isolation across all tables (Phase C)
- Desktop EXE client (documented as future)
- Financial ledger / GL integration
- Multi-marketplace (Amazon, etc.)

## 5. Business rules (summary)

| ID | Rule |
|----|------|
| BR-1 | Each Flipkart account email is unique in the system |
| BR-2 | Members own records they create; admins see all |
| BR-3 | Super-admin is required to delete members or manage tenants |
| BR-4 | Card PAN/CVV never stored in plaintext |
| BR-5 | Flipkart account passwords encrypted at rest (`passwordEnc`) |
| BR-6 | Order runs respect concurrency limit (system setting) |
| BR-7 | OTP sessions expire; manual OTP fallback allowed |
| BR-8 | Inventory available qty = purchased − assigned + returned |

## 6. Constraints

- Flipkart UI changes can break Playwright selectors (operational risk)
- OTP delivery depends on SMS path (APK or OTP platform)
- VPS deployment uses tar+SCP (no git pull on server)
- PostgreSQL and Redis are required in production

## 7. Assumptions

- Operators have legal authority to use stored payment credentials
- Chrome/Chromium available in API container for headless automation
- HTTPS termination at nginx reverse proxy

## 8. Risks

| Risk | Mitigation |
|------|------------|
| Account lockout / captcha | Stealth plugin, manual intervention status, alerts |
| Credential leak | AES encryption, RBAC, no password in API responses |
| Data loss | Postgres volume backups (see Backup guide) |
| Stale SuperCoin balance | Worker refresh + manual import |

## 9. Approval criteria

Phase A + B considered complete when: field parity docs green, RBAC enforced, VPS deploy successful, `prisma db push` on production, health endpoints 200.
