# Enterprise Commerce Automation Platform — Master Blueprint

**Product:** Flipkart Automation Suite + SMS OTP Forwarder (unified platform)  
**Target VPS:** Ubuntu 24.04 · 8 vCPU · 16 GB RAM · 400 GB NVMe · Docker  
**Date:** 2026-06-24

---

## 1. BRD — Business Requirements

| Goal | Success Metric |
|------|----------------|
| Centralize Flipkart order automation | 90%+ checkout success without manual OTP |
| Single admin for commerce + OTP | One login, one dashboard |
| Excel-driven operations | Import/export all asset types |
| Audit-ready finance | Invoice + tracking reports retained 7 years |
| Low cost | Single VPS under $80/mo at current scale |

**Stakeholders:** Operations team, account managers, finance, IT admin.

---

## 2. PRD — Product Requirements (MVP vs Enterprise)

| Module | MVP (Now) | Phase 2 | Enterprise |
|--------|-----------|---------|------------|
| Auth + RBAC | JWT, 2 roles | MFA, 7 roles | SSO, SAML |
| Accounts/Cards/GC/Coupons | CRUD + CSV | Mobile, OTP key link | Multi-tenant vault |
| Order automation | Playwright + BullMQ | Scheduler cron | Workflow builder |
| OTP | APK + platform proxy | Multi-device | Dedicated mobile fleet |
| Tracking/Invoices | Scrape + PDF parse | GST master report | OCR AI |
| Analytics | Dashboard KPIs | Cost ledger | Predictive AI |

---

## 3. Solution Architecture

```mermaid
flowchart TB
    subgraph Clients
        WEB[Next.js Admin]
        APK[Android OTP APK]
        PY[Python CLI wait-key]
    end

    subgraph VPS["Ubuntu VPS /opt/platform"]
        NGINX[Nginx Proxy Manager]
        FK_API[flipkart-api :4000]
        FK_WEB[flipkart-web :3000]
        OTP_API[otp-api PM2 :5055]
        PG[(PostgreSQL)]
        RD[(Redis)]
        WK[BullMQ Workers]
    end

    WEB --> NGINX --> FK_WEB
    WEB --> FK_API
    FK_API --> PG
    FK_API --> RD
    FK_API --> OTP_API
    WK --> PG
    APK --> OTP_API
    PY --> OTP_API
    OTP_API --> FK_API
```

**Rules:** Single login panel (Flipkart), single Postgres for commerce, OTP platform as microservice with admin proxy.

---

## 4–6. Architecture Diagrams

### High-Level
- **Presentation:** Next.js 15 dashboard  
- **API:** Express (current) → NestJS (Phase 2)  
- **Data:** PostgreSQL + Redis  
- **Automation:** Playwright workers  
- **Mobile:** Kotlin SMS forwarder  

### Low-Level (order run)
1. `POST /api/order-runs` → BullMQ job  
2. Worker loads Account + Card/GiftCard from PG  
3. `FlipkartCheckoutBot.login()` → creates `OtpSession`  
4. APK POST `/api/webhook/otp` or OTP platform relay  
5. Bot completes checkout → updates `OrderRun.status`  
6. Socket.io broadcasts to dashboard  

### ER Diagram (core)

```mermaid
erDiagram
    User ||--o| MemberPermission : has
    Account ||--o{ Coupon : has
    Account ||--o{ OrderRunAccount : used_in
    OrderRun ||--o{ OrderRunAccount : uses
    OrderRun ||--o| Card : pays_with
    OrderRun ||--o| GiftCard : pays_with
    OrderRun ||--o{ OtpSession : triggers
    OrderRun ||--o{ TrackingEntry : produces
    Account ||--o{ TrackingEntry : owns
```

Full DDL: `packages/database/prisma/schema.prisma`

---

## 7. Database Schema

15 models today. Phase 2 additions:
- `Tenant`, `InventoryLedger`, `ReturnRequest`, `FinancialLedger`, `Workflow`, `ProxyPool`, `BrowserProfile`

See `docs/FIELD_MAPPING_GAP_ANALYSIS.md` for CSV parity.

---

## 8. API Specification

Base: `https://api.flipkart.{DOMAIN}/api`

| Area | Key Endpoints |
|------|---------------|
| Auth | `POST /auth/login` (Flipkart + OTP admin fallback) |
| Accounts | CRUD + `/import` + `/export` |
| Orders | CRUD + `/retry` + `/otp/manual` |
| OTP Platform | `/otp-platform/config`, `/users` (proxy) |
| Webhook | `POST /webhook/otp` |

OpenAPI generation: Phase 2 (`swagger-jsdoc`).

---

## 9. Docker Architecture

```text
/opt/platform/
├── docker-compose.yml    # postgres, redis, flipkart-api, flipkart-web
├── projects/
│   ├── flipkart-automation-suite/
│   └── sms-otp-forwarder/   # PM2 otp-api
└── nginx/
```

Flipkart API env:
```env
OTP_PLATFORM_URL=http://otp-api:5055
OTP_PLATFORM_ADMIN_EMAIL=admin@otp-platform.local
OTP_PLATFORM_ADMIN_PASSWORD=${OTP_ADMIN_PASSWORD}
```

---

## 10. Folder Structure

```text
flipkart-automation-suite/
├── apps/api/          # Express + BullMQ
├── apps/web/          # Next.js dashboard
├── packages/database/ # Prisma
├── packages/automation/ # Playwright bot
├── android/sms-listener/
└── docs/
    ├── samples/       # Excel/CSV templates
    ├── FIELD_MAPPING_GAP_ANALYSIS.md
    └── ENTERPRISE_PLATFORM_BLUEPRINT.md
```

---

## 11. Security Architecture

| Layer | Control |
|-------|---------|
| Transport | TLS via Nginx + Let's Encrypt |
| Auth | JWT access + refresh, RBAC |
| Secrets | AES-256-GCM for cards, bcrypt passwords |
| OTP webhook | `X-Webhook-Secret` + rate limit |
| Audit | `AuditLog` model (expand to 7yr retention) |
| Multi-tenant | Row-level `tenantId` (Phase 2) |

---

## 12. OTP APK Architecture

```mermaid
sequenceDiagram
    Phone->>OTP Platform: SMS received
    OTP Platform->>OTP Platform: Extract 6-digit OTP
    OTP Platform->>Flipkart API: POST /v1/otp/in or webhook
    Flipkart Worker->>Flipkart API: Poll OtpSession
    Flipkart Worker->>Flipkart: Inject OTP in browser
```

Unified admin: Flipkart login accepts `admin@otp-platform.local`; dashboard shows OTP users at **SMS OTP Platform**.

---

## 13. Playwright Architecture

- `FlipkartCheckoutBot` in `packages/automation`
- Stealth plugin, persisted `storageState` per account
- Human-in-the-loop: CAPTCHA → `MANUAL_INTERVENTION` status
- Headless on VPS (`HEADLESS=true`)

---

## 14. UI Wireframes (sidebar modules)

| Section | Pages |
|---------|-------|
| Dashboard | KPIs, queue summary |
| Management | Members, Cards, Gift Cards, Invoices |
| Workspace | Accounts, Coupons, Checkout, Processing, Tracking, Invoice Orders, **SMS OTP Platform** |

Matches screenshot workflow: import assets → configure checkout → monitor processing → track → invoice.

---

## 15. Development Roadmap

| Sprint | Deliverable |
|--------|-------------|
| S1 (done) | Monorepo, schema, CRUD, bot MVP |
| S2 (done) | OTP platform v2.2, unified admin login |
| S3 | Master tracking Excel, account mobile/otpKey |
| S4 | Inventory + returns |
| S5 | NestJS migration, OpenAPI |
| S6 | Multi-tenant + workflow builder |

---

## 16. Sprint Plan (next 10 days)

See `docs/TEAM_WORK_PLAN_10_DAYS.md`

---

## 17. Cost Estimation (monthly)

| Item | Cost |
|------|------|
| VPS 8vCPU/16GB | ~$40–80 |
| Domain + SSL | ~$2 |
| Proxies (optional) | $50–200 |
| Play Store (OTP app) | $25 one-time |
| **Total MVP** | **~$50–100/mo** |

---

## 18. Deployment Guide

1. Clone repos to `/opt/platform/projects/`
2. `bash bootstrap.sh`
3. Set `.env` secrets (Postgres, JWT, OTP admin)
4. `docker compose up -d --build flipkart-api flipkart-web`
5. `pm2 start` OTP server
6. `certbot --nginx` for SSL
7. Import sample CSVs from `docs/samples/`

---

## 19. Backup Strategy

| Asset | Frequency | Tool |
|-------|-----------|------|
| PostgreSQL | Daily | `pg_dump` → `/opt/platform/backups/` |
| Redis | Weekly | RDB snapshot |
| OTP JSON DB | Daily | file copy |
| Invoice PDFs | Daily | rsync to backup volume |

Retention: 30 daily, 12 monthly, 7yr audit archive (Phase 2).

---

## 20. Monitoring Strategy

| Tool | Monitors |
|------|----------|
| Docker health | Container restarts |
| PM2 | OTP API uptime |
| Bull Board | Queue depth, failed jobs |
| Phase 2: Grafana + Prometheus | CPU, RAM, API latency |
| Alerts | Email/WhatsApp on failed order spike |

---

## 21. Production Readiness Checklist

- [ ] SSL on all public URLs  
- [ ] Change default admin passwords  
- [ ] `JWT_SECRET`, `ENCRYPTION_KEY` rotated  
- [ ] Flipkart containers running on VPS  
- [ ] OTP platform reachable from flipkart-api  
- [ ] APK built and downloadable  
- [ ] Sample CSV import verified  
- [ ] Backup cron installed  

---

## 22–23. Source Code & DevOps Pipeline

- **Git:** `FlightPath-Infogain/flipkart-automation-suite`, `sms-otp-forwarder`
- **CI:** GitHub Actions (build + lint)
- **Deploy:** `vps-platform/DEPLOY-UPDATE.bat` or git pull + docker rebuild
- **Branch strategy:** `main` production, feature branches merged via PR

---

## 24. Scaling Strategy

| Load | Action |
|------|--------|
| &lt; 50 concurrent orders | Single VPS sufficient |
| 50–200 | Add worker replicas, Redis cluster |
| 200+ | Split API/workers, read replicas, S3 for PDFs |

---

## 25–27. Version Roadmap

### MVP (current)
Accounts, cards, coupons, checkout bot, OTP relay, tracking, invoices, unified admin.

### Phase 2 (3 months)
Inventory, returns, master tracking report, MFA, NestJS, tenant model.

### Enterprise (6–12 months)
Workflow builder, AI assistant, OCR fraud detection, public API, multi-region.

---

## Unified OTP Admin (implemented 2026-06-24)

1. **Login:** `admin@otp-platform.local` works on Flipkart login page  
2. **API proxy:** `/api/otp-platform/*` → sms-otp-forwarder admin APIs  
3. **UI:** Workspace → SMS OTP Platform (users, config, link to full admin)  
4. **Env:** `OTP_PLATFORM_URL`, `OTP_PLATFORM_ADMIN_EMAIL`, `OTP_PLATFORM_ADMIN_PASSWORD`
