# High-Level Design (HLD)

## 1. Layered architecture

```mermaid
flowchart TB
    subgraph Presentation
        P1[Next.js Pages]
        P2[Auth Context]
        P3[CRUD Components]
    end
    subgraph Application
        A1[Express Routers]
        A2[Zod Validation]
        A3[RBAC Middleware]
    end
    subgraph Domain
        D1[Order Orchestration]
        D2[Import/Export]
        D3[OTP Session Manager]
    end
    subgraph Infrastructure
        I1[Prisma / PostgreSQL]
        I2[BullMQ / Redis]
        I3[Playwright]
        I4[Socket.io]
    end
    P1 --> A1
    A1 --> A3 --> D1
    D1 --> I2
    D1 --> I3
    A1 --> I1
    D1 --> I4
```

## 2. Component responsibilities

| Component | Responsibility | Depends on |
|-----------|----------------|------------|
| `apps/web` | UI, permission-gated nav, API client | API via `/api` proxy |
| `apps/api` | HTTP API, webhooks, socket broadcast | database, automation, redis |
| `packages/database` | Schema, Prisma client, seed | PostgreSQL |
| `packages/automation` | Browser bots, crypto, parsers | Playwright, database |
| `android/sms-listener` | Capture SMS → webhook | API webhook |

## 3. Module map (logical)

| Business module | API prefix | UI path | DB models |
|-----------------|------------|---------|-----------|
| Auth | `/api/auth` | `/login`, `/settings/account` | User |
| Members | `/api/members` | `/management/members` | User, MemberPermission |
| Accounts | `/api/accounts` | `/workspace/accounts` | Account |
| Coupons | `/api/coupons` | `/workspace/coupons` | Coupon, Account |
| Checkout | `/api/order-runs` POST | `/workspace/checkout` | OrderRun, OrderRunAccount |
| Processing | `/api/order-runs` GET | `/workspace/processing` | OrderRun |
| Tracking | `/api/tracking` | `/workspace/tracking` | TrackingEntry |
| Invoices | `/api/invoices` | `/management/invoices`, `/workspace/invoice-orders` | InvoiceRecord |
| Payments | `/api/cards`, `/api/gift-cards` | `/management/cards`, `/management/gift-cards` | Card, GiftCard |
| Inventory | `/api/inventory` | `/management/inventory` | InventoryItem |
| Tenants | `/api/tenants` | `/management/tenants` | Tenant |
| OTP | `/api/webhook`, `/api/otp-*` | `/workspace/sms-apk` | OtpSession, ApkSession |
| Settings | `/api/settings` | Dashboard concurrency | SystemSetting |

## 4. Security zones

| Zone | Exposure | Auth |
|------|----------|------|
| Public web | Internet via nginx | Login page only |
| Authenticated API | Via Next proxy | JWT Bearer |
| Webhooks | Internal/APK | `X-Webhook-Secret` |
| Data tier | Docker network only | Connection strings |

## 5. Scalability notes

Current: single VPS, API container runs API + workers (`--worker`).

Scale-out path:
1. Split worker process (`dev:worker` / separate container)
2. Increase BullMQ concurrency via settings
3. Read replicas for reporting (future)

## 6. Interface contracts

- **REST:** JSON bodies, Zod-validated
- **Export:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- **WebSocket:** `order:status`, `notification` events
- **Webhook:** JSON `{ sessionId, otp, ... }`

## 7. Error model

| Code | Meaning |
|------|---------|
| 400 | Validation (Zod) |
| 401 | Missing/invalid JWT |
| 403 | Wrong password / insufficient permission |
| 404 | Not found (including ownership mask) |
| 409 | Conflict (duplicate email, tenant has users) |
| 500 | Unhandled server error |
