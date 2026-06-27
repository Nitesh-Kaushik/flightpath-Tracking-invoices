# Glossary

## Business terms

| Term | Definition |
|------|------------|
| SuperCoin | Flipkart loyalty currency applied at checkout |
| Fast Track | Manual tracking entry by Flipkart order ID |
| Master tracking report | Excel export of all tracking fields including return/refund |
| SKU ledger | Inventory module tracking purchased/assigned/returned qty |
| Operator | User who runs checkout and tracking (often Member role) |

## Technical terms

| Term | Definition |
|------|------------|
| OrderRun | Database record + queue job for one checkout attempt |
| ownerId | User ID scoping row-level data for members |
| storageState | Playwright persisted cookies/localStorage JSON |
| BullMQ | Redis-backed job queue library |
| OTP session | Temporary record waiting for SMS OTP delivery |
| passwordEnc | AES-encrypted Flipkart account password |
| ownerScope | Prisma filter `{}` for admins, `{ ownerId }` for members |

## Roles

| Role | Scope |
|------|-------|
| SUPER_ADMIN | Full platform |
| ADMIN | All data, most modules |
| MEMBER | Own data, permitted modules |

## Status enums

| Enum | Key values |
|------|------------|
| OrderRunStatus | Queued → Success / Failed / CaptchaBlocked |
| ReturnStatus | None, ReturnRequested, InTransit, Returned, Rejected |
| RefundStatus | None, Pending, Processed, Failed |

## Acronyms

| Acronym | Meaning |
|---------|---------|
| RBAC | Role-Based Access Control |
| RPA | Robotic Process Automation (Playwright) |
| OTP | One-Time Password (SMS) |
| JWT | JSON Web Token |
| ADR | Architecture Decision Record |
| BRD | Business Requirements Document |
| PRD | Product Requirements Document |
| HLD | High-Level Design |
| LLD | Low-Level Design |
