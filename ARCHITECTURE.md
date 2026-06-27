# Flipkart E-Commerce Automation Suite — System Architecture

## Executive Summary

A production-grade monorepo for orchestrating Flipkart checkout, tracking, and invoice workflows across multiple accounts. The system separates concerns into four deployable units: **Admin Dashboard**, **API + Queue Workers**, **Automation Engine**, and **SMS OTP Companion APK**.

---

## Tech Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Frontend** | Next.js 15 (App Router), React 19, Tailwind CSS, shadcn/ui, TanStack Table | SSR + API routes, persistent sidebar layout, CSV/Excel import via `papaparse` + `xlsx` |
| **API Gateway** | Express 5, Zod validation, JWT + refresh tokens | Thin REST layer; delegates heavy work to queue |
| **Real-time** | Socket.io | Live order queue status, captcha alerts, APK connection heartbeat |
| **Job Queue** | BullMQ + Redis 7 | Concurrent order runs with configurable parallelism |
| **Automation** | Playwright (Chromium), `playwright-extra` + stealth plugin | Anti-detection; aligns with existing Python scripts in workspace |
| **Database** | PostgreSQL 16 + Prisma ORM | Relational integrity for FK joins (Account ↔ Coupon ↔ Order) |
| **Encryption** | AES-256-GCM (`node:crypto`) | Card PAN/CVV at rest; key from `ENCRYPTION_KEY` env |
| **PDF Parsing** | `pdf-parse` + custom regex extractor | Invoice field extraction → Excel export |
| **Android APK** | Kotlin, Retrofit2, WorkManager | SMS broadcast receiver → webhook POST |
| **Object Storage** | S3-compatible (MinIO / AWS S3) | Invoice PDFs, export artifacts |
| **Observability** | Pino logger, Bull Board UI | Job introspection, structured logs |

---

## High-Level Architecture

```mermaid
flowchart TB
    subgraph Client
        WEB[Next.js Dashboard]
        APK[SMS OTP APK]
    end

    subgraph API["API Server (Express)"]
        REST[REST Endpoints]
        WS[Socket.io]
        WH["/api/webhook/otp"]
    end

    subgraph Queue["Redis + BullMQ"]
        Q1[order-runs]
        Q2[supercoin-refresh]
        Q3[invoice-fetch]
        Q4[tracking-sync]
    end

    subgraph Workers["Automation Workers"]
        BOT[FlipkartCheckoutBot]
        TRK[TrackingScraper]
        INV[InvoiceParser]
    end

    subgraph Data
        PG[(PostgreSQL)]
        S3[(S3 / MinIO)]
    end

    WEB --> REST
    WEB <--> WS
    APK --> WH
    REST --> Q1 & Q2 & Q3 & Q4
    WH --> BOT
    Q1 --> BOT
    Q2 --> BOT
    Q3 --> INV
    Q4 --> TRK
    BOT & TRK & INV --> PG
    INV --> S3
    WS --> WEB
```

---

## Database Schema Overview

Five core domain tables map 1:1 to CSV import structures:

1. **Account** — Flipkart login identities with OTP routing mode
2. **Card** — AES-encrypted payment credentials
3. **GiftCard** — Gift card number + PIN
4. **Coupon** — Account-scoped promo codes
5. **OrderRun** — Checkout configuration + execution state

Supporting tables: `User`, `MemberPermission`, `Notification`, `OtpSession`, `TrackingEntry`, `InvoiceRecord`, `SystemSetting`, `ApkSession`.

See `packages/database/prisma/schema.prisma` for full DDL.

---

## OTP Webhook Flow

```mermaid
sequenceDiagram
    participant W as Worker (Playwright)
    participant API as Express API
    participant R as Redis (OtpSession)
    participant APK as Android APK

    W->>API: POST /api/runs/:id/start
    W->>W: Navigate Flipkart login, request OTP
    W->>R: Register pending OTP session (runId, accountEmail)
    W->>W: await waitForOtp(sessionId, timeout=120s)

    APK->>APK: SMS_RECEIVED broadcast
    APK->>APK: Regex: Flipkart + 6-digit OTP
    APK->>API: POST /api/webhook/otp {sessionId, otp, deviceId}
    API->>R: Resolve pending promise
    API-->>W: OTP delivered via EventEmitter
    W->>W: Inject OTP into DOM, continue checkout
```

When `manual_otp = true`, the dashboard shows an input field; user submits OTP via `POST /api/runs/:id/otp/manual`.

---

## Order Execution State Machine

```
QUEUED → LOGGING_IN → IN_CART → APPLYING_OFFERS → PAYMENT → PLACING_ORDER → SUCCESS
                              ↘ CONSTRAINT_FAILED
                              ↘ CAPTCHA_BLOCKED → MANUAL_INTERVENTION
                              ↘ FAILED (any uncaught error)
```

**Constraint checks (mandatory, pre-payment):**
- `cartTotal <= total_price`
- `estimatedDelivery <= latest_delivery_date`

---

## API Structure

### Auth & RBAC
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/login` | JWT issuance |
| POST | `/api/auth/refresh` | Token refresh |
| GET/POST | `/api/members` | Sub-user CRUD with sidebar permissions |

### Domain CRUD + Import/Export
| Method | Path | Description |
|--------|------|-------------|
| GET/POST/PATCH/DELETE | `/api/accounts` | Flipkart accounts |
| POST | `/api/accounts/import` | CSV bulk import |
| GET | `/api/accounts/export` | Excel download |
| * | `/api/cards`, `/api/gift-cards`, `/api/coupons` | Same pattern |

### Order Engine
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/order-runs` | Create run from checkout form |
| GET | `/api/order-runs` | List with live status |
| PATCH | `/api/settings/concurrency` | Set concurrent order limit |
| POST | `/api/order-runs/:id/retry` | Re-queue failed run |

### Webhooks & Real-time
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/webhook/otp` | APK OTP delivery |
| POST | `/api/webhook/apk/heartbeat` | APK connection status |
| WS | `/socket` | Status broadcasts |

### Tracking & Invoices
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/tracking/recent` | Internal runs |
| POST | `/api/tracking/fast` | Add external order ID |
| GET | `/api/tracking/merged` | Consolidated view |
| POST | `/api/invoices/parse` | Upload PDF folder → Excel |
| POST | `/api/invoices/fetch` | Headless PDF download job |

---

## Anti-Bot Resilience

1. **Stealth init script** — `navigator.webdriver` override (matches existing scripts)
2. **Randomized delays** — `50–2000ms` between keystrokes and clicks
3. **Real Chrome binary** — Optional `CHROME_EXECUTABLE_PATH`
4. **Proxy rotation** — Per-run proxy from `Account.proxyUrl`
5. **Fingerprint persistence** — `storageState` saved per account after login
6. **CAPTCHA detection** — DOM selectors for reCAPTCHA/hCaptcha → pause job, notify dashboard

---

## Deployment Topology

```
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│  Vercel / VPS   │   │  Worker VPS xN  │   │  Redis + PG     │
│  Next.js (web)  │   │  Playwright     │   │  (managed)      │
│  Express (api)  │   │  BullMQ consumer│   │                 │
└─────────────────┘   └─────────────────┘   └─────────────────┘
```

Workers require a Linux VPS with Chromium dependencies (`npx playwright install-deps`).

---

## Environment Variables

```env
DATABASE_URL=postgresql://...
REDIS_URL=redis://localhost:6379
JWT_SECRET=...
ENCRYPTION_KEY=64-char-hex-aes-256-key
CHROME_EXECUTABLE_PATH=/usr/bin/google-chrome
OTP_WEBHOOK_SECRET=shared-secret-for-apk
SOCKET_CORS_ORIGIN=http://localhost:3000
S3_BUCKET=flipkart-invoices
```

---

## Security Notes

- Card fields encrypted at application layer before Prisma write
- APK webhook requires `X-Webhook-Secret` header + device JWT
- RBAC enforced via middleware on every route
- Audit log on all card/gift-card reads
- Rate limiting on OTP webhook (5 req/min per session)
