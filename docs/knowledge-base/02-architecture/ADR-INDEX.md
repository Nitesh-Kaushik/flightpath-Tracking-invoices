# Architecture Decision Records (ADR)

## ADR-001: npm monorepo with workspaces

| Field | Value |
|-------|-------|
| Status | Accepted |
| Context | Shared types between API, automation, and DB |
| Decision | `apps/*` + `packages/*` workspaces |
| Consequences | Single `npm run build`; shared Prisma client |

## ADR-002: Prisma over raw SQL

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | Prisma ORM + `db push` for prototyping/VPS |
| Consequences | Fast iteration; migrate to `migrate deploy` for strict prod history (Phase C) |

## ADR-003: BullMQ for order automation

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | Redis-backed BullMQ, concurrency from `SystemSetting` |
| Consequences | Requires Redis; worker colocated with API on VPS |

## ADR-004: Playwright with stealth plugin

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | `playwright-extra` + puppeteer stealth |
| Consequences | Chrome in container; captcha still possible |

## ADR-005: Same-origin API via Next.js rewrite

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | Browser calls `/api/*` on web origin; server proxies to Express |
| Consequences | No CORS issues for dashboard; `API_URL` baked at Docker build |

## ADR-006: ownerId row isolation (not tenantId yet)

| Field | Value |
|-------|-------|
| Status | Accepted (Phase A/B) |
| Decision | Members filtered by `ownerId`; admins see all |
| Consequences | `Tenant` model exists but full isolation deferred to Phase C |

## ADR-007: Tar-based VPS deploy (no git pull)

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | `deploy-to-vps.ps1` packages tar → SCP → extract |
| Consequences | Reliable without GitHub PAT on server; manual script run |

## ADR-008: AES-256-GCM for secrets at rest

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | Cards, gift cards, account passwords encrypted |
| Consequences | `ENCRYPTION_KEY` required in production |

## ADR-009: Seed does not overwrite admin password by default

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | `SEED_ADMIN_FORCE_SYNC=false` unless explicit |
| Consequences | UI password changes persist across restarts |

## ADR-010: Super-admin-only modules

| Field | Value |
|-------|-------|
| Status | Accepted |
| Decision | `smsApk`, `tenants` restricted to SUPER_ADMIN |
| Consequences | Admins cannot access OTP platform proxy or tenant CRUD |

---

## Adding a new ADR

Copy template:

```markdown
## ADR-NNN: Title
| Field | Value |
| Status | Proposed / Accepted / Superseded |
| Context | ... |
| Decision | ... |
| Consequences | ... |
```
