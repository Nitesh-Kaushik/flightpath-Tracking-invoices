# Engineering Knowledge Base — Commerce Automation Platform

**Product:** Commerce Automation Platform (FlightPath)  
**Primary repo:** `flipkart-automation-suite`  
**Related repos:** `sms-otp-forwarder` (OTP Platform), `vps-platform` (infra)  
**Platform index:** [`../../../../workspace/project-docs/COMMERCE-PLATFORM-KB.md`](../../../../workspace/project-docs/COMMERCE-PLATFORM-KB.md)  
**Last aligned with code:** `main` @ Phase B + OTP admin v1.6

This knowledge base enables onboarding in ~2 hours, safe maintenance, DevOps recovery, QA coverage, and autonomous AI agent work.

---

## How to use this KB

| Audience | Start here |
|----------|------------|
| New developer | [KICKOFF_MESSAGE.md](../../KICKOFF_MESSAGE.md) → [Developer Onboarding](11-people/DEVELOPER-ONBOARDING.md) → **[Dependency & Git workflow](../DEPENDENCY_AND_GIT_WORKFLOW.md)** → [Team Workflow](../TEAM_WORKFLOW.md) |
| Architect | [Solution Architecture](02-architecture/SOLUTION-ARCHITECTURE.md) → **[Dependency & Git workflow](../DEPENDENCY_AND_GIT_WORKFLOW.md)** → [ADR Index](02-architecture/ADR-INDEX.md) |
| DevOps | [Deployment Guide](08-devops/DEPLOYMENT.md) → [Operations Runbook](08-devops/OPERATIONS-RUNBOOK.md) |
| QA / people | [Developer Onboarding](11-people/DEVELOPER-ONBOARDING.md) · **[Team Workflow (automation + platform)](../TEAM_WORKFLOW.md)** |
| Business / PM | [BRD](01-executive/BRD.md) → [PRD](01-executive/PRD.md) |
| End user | [User Manual](11-people/USER-MANUAL.md) |
| Platform admin | [Administrator Manual](11-people/ADMINISTRATOR-MANUAL.md) |

---

## Document map

### 01 — Executive
- [BRD — Business Requirements](01-executive/BRD.md)
- [PRD — Product Requirements](01-executive/PRD.md)

### 02 — Architecture
- [Solution Architecture](02-architecture/SOLUTION-ARCHITECTURE.md)
- [High-Level Design (HLD)](02-architecture/HLD.md)
- [Low-Level Design (LLD)](02-architecture/LLD.md)
- [Architecture Decision Records (ADR)](02-architecture/ADR-INDEX.md)

### 03 — Database
- [ER Diagram](03-database/ER-DIAGRAM.md)
- [Database Dictionary](03-database/DATABASE-DICTIONARY.md)

### 04 — API
- [API Reference](04-api/API-REFERENCE.md)
- [OpenAPI 3.1 Spec](04-api/openapi.yaml)

### 05 — Modules (deep dives)
- [Module Index](05-modules/MODULE-INDEX.md)
- [Auth & RBAC](05-modules/auth-rbac.md)
- [Flipkart Accounts](05-modules/accounts.md)
- [Checkout & Order Runs](05-modules/checkout-order-runs.md)
- [Coupons & SuperCoins](05-modules/coupons-supercoins.md)
- [Cards & Gift Cards](05-modules/payments.md)
- [Tracking & Returns](05-modules/tracking.md)
- [Invoices](05-modules/invoices.md)
- [Inventory](05-modules/inventory.md)
- [Tenants](05-modules/tenants.md)
- [Members](05-modules/members.md)
- [OTP & SMS (Flipkart integration)](05-modules/otp-sms.md)
- [OTP Platform Server](05-modules/otp-platform-server.md)
- [Settings & Notifications](05-modules/settings-notifications.md)

### 06 — Automation package
- [Automation Package Reference](06-automation/AUTOMATION-PACKAGE.md)

### 07 — Frontend
- [Web Application](07-frontend/WEB-APPLICATION.md)

### 08 — DevOps
- [Infrastructure Guide](08-devops/INFRASTRUCTURE.md)
- [Docker Guide](08-devops/DOCKER.md)
- [Deployment Guide](08-devops/DEPLOYMENT.md)
- [Backup & Recovery](08-devops/BACKUP-RECOVERY.md)
- [Disaster Recovery Plan](08-devops/DISASTER-RECOVERY.md)
- [Operations Runbook](08-devops/OPERATIONS-RUNBOOK.md)

### 09 — Security
- [Security Handbook](09-security/SECURITY-HANDBOOK.md)

### 10 — Engineering standards
- [Coding Standards](10-engineering/CODING-STANDARDS.md)
- [Naming Standards](10-engineering/NAMING-STANDARDS.md)
- [Git Workflow & Branching](10-engineering/GIT-WORKFLOW.md)
- [Release Management](10-engineering/RELEASE-MANAGEMENT.md)
- [Dependency Register](10-engineering/DEPENDENCY-REGISTER.md)

### 11 — People & operations
- [Developer Onboarding](11-people/DEVELOPER-ONBOARDING.md)
- [Administrator Manual](11-people/ADMINISTRATOR-MANUAL.md)
- [User Manual](11-people/USER-MANUAL.md)
- [SOP Library](11-people/SOP-LIBRARY.md)

### 12 — Reference
- [AI Knowledge Base](12-reference/AI-KNOWLEDGE-BASE.md)
- [Glossary](12-reference/GLOSSARY.md)

### Meta
- [Maintenance — keeping docs alive](MAINTENANCE.md)

---

## Living documentation policy

When you change the codebase, update the matching KB section in the **same PR**:

| Change type | Update |
|-------------|--------|
| New API route | `04-api/openapi.yaml`, module doc, `GENERATED-ROUTE-INVENTORY.md` (run `npm run docs:update`) |
| OTP platform change | `05-modules/otp-platform-server.md` + `../sms-otp-forwarder/docs/knowledge-base/` |
| Schema model/field | `03-database/*`, affected module doc |
| New UI page | `07-frontend/WEB-APPLICATION.md`, module doc |
| Deploy/infra | `08-devops/*` |
| Architectural choice | New ADR in `02-architecture/ADR-INDEX.md` |
| Dependency bump | `10-engineering/DEPENDENCY-REGISTER.md` |

See [MAINTENANCE.md](MAINTENANCE.md) for the full checklist.
