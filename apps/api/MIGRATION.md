# API Migration Guide

This document lists file moves from the flat `routes/` + `lib/` layout to the modular architecture.

## Shared Infrastructure (new)

| New Path | Source |
|----------|--------|
| `src/config/env.ts` | Extracted from `process.env` usage across codebase |
| `src/shared/auth/jwt.ts` | `src/lib/auth.ts` |
| `src/shared/services/rbac.ts` | `src/lib/rbac.ts` |
| `src/shared/services/ownership.ts` | `src/lib/ownership.ts` |
| `src/shared/services/otp-platform.ts` | `src/lib/otp-platform.ts` |
| `src/shared/services/tenant-subscription.ts` | `src/lib/tenant-subscription.ts` |
| `src/shared/utils/params.ts` | `src/lib/params.ts` |
| `src/shared/utils/export.ts` | `src/lib/export.ts` |
| `src/shared/utils/account-type.ts` | `src/lib/account-type.ts` |
| `src/shared/redis.ts` | `src/lib/redis.ts` |
| `src/shared/middleware/auth.ts` | `src/middleware/auth.ts` |
| `src/shared/middleware/error-handler.ts` | `src/middleware/error-handler.ts` |
| `src/shared/middleware/async-handler.ts` | **new** |
| `src/shared/errors/app-error.ts` | **new** |
| `src/shared/logger/index.ts` | **new** (pino) |
| `src/app.ts` | Extracted from `src/index.ts` |

## Jobs

| New Path | Source |
|----------|--------|
| `src/jobs/worker.ts` | `src/worker.ts` |
| `src/jobs/queues/order-queue.ts` | `src/queues/order-queue.ts` |
| `src/jobs/queues/supercoin-queue.ts` | `src/queues/supercoin-queue.ts` |

## Feature Modules (routes → modules)

Each former `src/routes/<name>.ts` is now `src/modules/<feature>/` with layered files. `src/routes/<name>.ts` remains as a one-line re-export.

| Route File | Module Directory |
|------------|------------------|
| `routes/auth.ts` | `modules/auth/` |
| `routes/tenants.ts` | `modules/tenants/` |
| `routes/members.ts` | `modules/members/` |
| `routes/accounts.ts` | `modules/accounts/` |
| `routes/cards.ts` | `modules/cards/` |
| `routes/gift-cards.ts` | `modules/gift-cards/` |
| `routes/coupons.ts` | `modules/coupons/` |
| `routes/inventory.ts` | `modules/inventory/` |
| `routes/order-runs.ts` | `modules/order-runs/` |
| `routes/tracking.ts` | `modules/tracking/` |
| `routes/invoices.ts` | `modules/invoices/` |
| `routes/settings.ts` | `modules/settings/` |
| `routes/webhook.ts` | `modules/webhook/` |
| `routes/otp-sessions.ts` | `modules/otp-sessions/` |
| `routes/otp-platform.ts` | `modules/otp-platform/` |

## Deleted (replaced by shared/ or modules/)

- `src/lib/*` (all files)
- `src/middleware/*` (all files)
- `src/queues/*` (all files)
- `src/worker.ts`

## Import Path Changes

| Old Import | New Import |
|------------|------------|
| `../lib/auth` | `../../shared/auth/jwt` |
| `../lib/rbac` | `../../shared/services/rbac` |
| `../lib/ownership` | `../../shared/services/ownership` |
| `../lib/otp-platform` | `../../shared/services/otp-platform` |
| `../lib/tenant-subscription` | `../../shared/services/tenant-subscription` |
| `../lib/params` | `../../shared/utils/params` |
| `../lib/export` | `../../shared/utils/export` |
| `../lib/account-type` | `../../shared/utils/account-type` |
| `../lib/redis` | `../../shared/redis` |
| `../middleware/auth` | `../../shared/middleware/auth` |
| `../middleware/error-handler` | `../../shared/middleware/error-handler` |
| `../queues/order-queue` | `../../jobs/queues/order-queue` |
| `../queues/supercoin-queue` | `../../jobs/queues/supercoin-queue` |
| `./worker` | `./jobs/worker` |

## Package Script Changes

- `dev:worker`: `src/worker.ts` → `src/jobs/worker.ts`
- `start:worker`: `dist/worker.js` → `dist/jobs/worker.js`

## Behavior

All endpoint paths, middleware order, validation rules, and business logic are preserved verbatim from the original route files.
