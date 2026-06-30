# API Architecture

## Overview

The `@flipkart/api` service is an Express HTTP API with Socket.IO for real-time order status. It follows a **feature-module** layout: each domain area owns its routes, controllers, services, repositories, and Zod validators.

## Directory Layout

```
src/
├── app.ts                 # Express app factory (middleware + route mounting)
├── index.ts               # HTTP server bootstrap + Socket.IO + optional worker
├── socket.ts              # Socket.IO broadcast helpers
├── config/
│   └── env.ts             # Centralized environment variables
├── shared/
│   ├── auth/jwt.ts        # JWT + password hashing (formerly lib/auth.ts)
│   ├── errors/app-error.ts
│   ├── logger/index.ts    # Pino logger
│   ├── middleware/
│   │   ├── async-handler.ts
│   │   ├── auth.ts
│   │   └── error-handler.ts
│   ├── redis.ts           # BullMQ Redis connection
│   ├── services/          # Cross-cutting domain services
│   │   ├── rbac.ts
│   │   ├── ownership.ts
│   │   ├── otp-platform.ts
│   │   └── tenant-subscription.ts
│   └── utils/
│       ├── params.ts
│       ├── export.ts
│       └── account-type.ts
├── jobs/
│   ├── worker.ts          # BullMQ workers (orders + SuperCoin refresh)
│   └── queues/
│       ├── order-queue.ts
│       └── supercoin-queue.ts
├── modules/
│   └── <feature>/         # One folder per API feature (see below)
└── routes/
    └── <feature>.ts       # Thin re-exports to modules (backward compat)
```

## Module Pattern

Each feature under `modules/<feature>/`:

| File | Responsibility |
|------|----------------|
| `<feature>.validators.ts` | Zod schemas for request validation |
| `<feature>.repository.ts` | Prisma database access |
| `<feature>.service.ts` | Business logic |
| `<feature>.controller.ts` | Express handlers via `asyncHandler` |
| `<feature>.routes.ts` | Router wiring (middleware + controllers) |
| `index.ts` | Exports `<feature>Router` |
| `README.md` | Brief module documentation |

## Request Flow

```mermaid
sequenceDiagram
    participant Client
    participant Express as app.ts
    participant Auth as shared/middleware/auth
    participant Routes as modules/*/routes
    participant Ctrl as modules/*/controller
    participant Svc as modules/*/service
    participant Repo as modules/*/repository
    participant DB as @flipkart/database

    Client->>Express: HTTP /api/*
    Express->>Auth: requireAuth / requirePermission
    Auth->>Routes: authorized request
    Routes->>Ctrl: handler (asyncHandler)
    Ctrl->>Svc: business logic
    Svc->>Repo: data access
    Repo->>DB: Prisma query
    DB-->>Repo: result
    Repo-->>Svc: entities
    Svc-->>Ctrl: DTO / result
    Ctrl-->>Client: JSON / Excel / status
```

## Dependency Diagram

```mermaid
flowchart TB
    subgraph apps_api [apps/api]
        Index[index.ts]
        App[app.ts]
        Modules[modules/*]
        Shared[shared/*]
        Jobs[jobs/worker + queues]
        Socket[socket.ts]
    end

    subgraph packages [packages]
        DB["@flipkart/database<br/>Prisma schema + client"]
        Auto["@flipkart/automation<br/>Playwright + crypto"]
    end

    subgraph infra [Infrastructure]
        PG[(PostgreSQL)]
        Redis[(Redis / BullMQ)]
    end

    Index --> App
    App --> Modules
    Modules --> Shared
    Modules --> DB
    Modules --> Auto
    Jobs --> DB
    Jobs --> Auto
    Jobs --> Redis
    Jobs --> Socket
    DB --> PG
```

## Suggested Future Improvements

| Priority | Improvement | Why |
|----------|-------------|-----|
| High | Extract `apps/worker` as separate deployable | Decouple HTTP from BullMQ workers in production |
| High | Add `prisma migrate deploy` in CI/CD | Replace `db push` with versioned migrations |
| Medium | Shared CRUD base for vault modules (cards, gift-cards, inventory) | Reduce duplicate list/export/import code |
| Medium | Unified `webhookAuth` middleware | Deduplicate secret checks in webhook + otp-sessions |
| Medium | Repository interfaces + unit tests per service | Safer refactors for multi-dev team |
| Low | OpenAPI generation from Zod validators | Auto-sync `docs/knowledge-base/04-api/openapi.yaml` |
| Low | Split `apps/web` into feature folders mirroring API | Align frontend with backend module boundaries |

## Features

| Module | Mount Path | Auth |
|--------|------------|------|
| auth | `/api/auth` | Mixed |
| webhook | `/api/webhook` | Webhook secret |
| otp-sessions | `/api/otp-sessions` | Secret or JWT |
| otp-platform | `/api/otp-platform` | JWT + smsApk |
| order-runs | `/api/order-runs` | JWT (router-level) |
| accounts | `/api/accounts` | JWT (router-level) |
| cards | `/api/cards` | JWT |
| gift-cards | `/api/gift-cards` | JWT |
| coupons | `/api/coupons` | JWT |
| members | `/api/members` | JWT |
| settings | `/api/settings` | JWT (router-level) |
| tracking | `/api/tracking` | JWT (router-level) |
| invoices | `/api/invoices` | JWT (router-level) |
| inventory | `/api/inventory` | JWT |
| tenants | `/api/tenants` | JWT |

## Background Jobs

- **order-runs** queue: Flipkart checkout automation via `FlipkartCheckoutBot`
- **supercoin-refresh** queue: SuperCoin balance scraping

Start worker: `npm run dev:worker -w @flipkart/api` or `node dist/jobs/worker.js`

## External Dependencies

- `@flipkart/database` — Prisma client
- `@flipkart/automation` — Playwright bots, encryption, PDF parsing
- Redis — BullMQ job queues