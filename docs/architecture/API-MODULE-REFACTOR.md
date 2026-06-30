# API Module Refactor — Lead / Team Onboarding

**Date:** 2026-06-30  
**Scope:** `apps/api` only (Express backend). Web (`apps/web`) and automation (`packages/automation`) unchanged.

## Why we refactored

The API had grown as 15 monolithic route files (~2,000 lines) with business logic, validation, and Prisma calls mixed together. That caused:

- Merge conflicts when multiple devs edited different features in the same file
- Hard onboarding for new team members
- No clear place to add tests per domain

## New layout (feature-based)

```
apps/api/src/
├── config/           # Environment variables
├── shared/           # Cross-cutting: auth, RBAC, export, logging, errors
├── modules/          # One folder per API domain (15 modules)
│   └── accounts/
│       ├── accounts.validators.ts   # Zod input schemas
│       ├── accounts.repository.ts   # Prisma only
│       ├── accounts.service.ts      # Business logic
│       ├── accounts.controller.ts   # HTTP handlers
│       ├── accounts.routes.ts       # Express Router wiring
│       ├── index.ts                 # Public export
│       └── README.md
├── jobs/             # BullMQ workers + queues
├── app.ts            # Express middleware + route mounting
└── index.ts          # HTTP server bootstrap
```

## Where to work (team assignments)

| Developer | Module folders | GitHub issues |
|-----------|----------------|---------------|
| **Ritik** | `modules/accounts`, `tracking`, `coupons`, `invoices`, `inventory`, `tenants` | #4, scrapers |
| **Vishal** | `modules/order-runs`, `modules/webhook`, `modules/otp-sessions` | #3, checkout |
| **Lead** | `packages/database`, `jobs/worker`, `shared/services/rbac` | Schema, deploy |

## Adding a new endpoint (checklist)

1. Add Zod schema in `<feature>.validators.ts`
2. Add Prisma call in `<feature>.repository.ts`
3. Add business logic in `<feature>.service.ts`
4. Add handler in `<feature>.controller.ts` (use `asyncHandler`)
5. Wire route in `<feature>.routes.ts`
6. Update module `README.md` and `docs/knowledge-base/04-api/openapi.yaml`

## Backward compatibility

`src/routes/*.ts` still exist as one-line re-exports. Old import paths from outside the API are unchanged:

```typescript
import { accountsRouter } from './routes/accounts'; // still works
```

## Related docs

| Doc | Path |
|-----|------|
| API architecture + diagrams | `apps/api/architecture.md` |
| File move list | `apps/api/MIGRATION.md` |
| Per-module README | `apps/api/src/modules/<feature>/README.md` |
| Team workflow | `docs/TEAM_WORKFLOW.md` |
| Module index (KB) | `docs/knowledge-base/05-modules/MODULE-INDEX.md` |
| Dependency graph | `docs/DEPENDENCY_AND_GIT_WORKFLOW.md` |

## Verify after changes

```bash
npm run build -w @flipkart/api
npm run dev -w @flipkart/api -- --worker   # terminal 1
npm run dev -w @flipkart/web               # terminal 2
```

Login: `admin@flipkart-suite.local` / `Admin@12345`
