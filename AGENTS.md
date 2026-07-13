# AI Agent Guide — Commerce Automation Platform

**Start here.** Full knowledge base: [`docs/knowledge-base/README.md`](docs/knowledge-base/README.md)  
**Human team playbook (bats + file map):** [`docs/TEAM_DEV_PLAYBOOK.md`](docs/TEAM_DEV_PLAYBOOK.md)

## What this is

Monorepo (`flipkart-automation-suite`) for Flipkart commerce automation: multi-account checkout, OTP handling, tracking, invoices, inventory, RBAC.

**Related:** OTP Platform in `../sms-otp-forwarder` — see [otp-platform-server.md](docs/knowledge-base/05-modules/otp-platform-server.md). Platform map: [COMMERCE-PLATFORM-KB.md](../COMMERCE-PLATFORM-KB.md).

## Quick orientation (2-minute)

| Layer | Path | Entry |
|-------|------|-------|
| Web UI | `apps/web` | Next.js 15 App Router, `/login`, `/workspace/*`, `/management/*` |
| API | `apps/api` | Express on `:4000`, feature modules in `src/modules/` |
| DB | `packages/database` | Prisma schema `prisma/schema.prisma` |
| RPA | `packages/automation` | Playwright bots, crypto, OTP manager |
| Smoke EXE | `desktop-client/` | Phase 0 login + accounts vs Local/VPS |
| Team bats | `team\` | INSTALL, PULL-AND-RUN, START-DB, MERGE, PUSH, BUILD/RUN-EXE |
| Deploy | `scripts/deploy-to-vps.ps1` | Tar deploy to `flightpath-vps` |

## Before changing code

1. Read module doc in `docs/knowledge-base/05-modules/` and `apps/api/src/modules/<feature>/README.md`
2. Check RBAC: `apps/api/src/shared/services/rbac.ts`, `ownership.ts`
3. Schema changes → `prisma db push` locally, update `docs/knowledge-base/03-database/`
4. New API → update `docs/knowledge-base/04-api/openapi.yaml`
5. Run `npm run build` from repo root

## API module layout

Each feature lives under `apps/api/src/modules/<feature>/` with `.validators.ts`, `.repository.ts`, `.service.ts`, `.controller.ts`, `.routes.ts`, and `index.ts`. See `apps/api/architecture.md`.

## Roles

- `SUPER_ADMIN` — all modules, all data, tenants, smsApk
- `ADMIN` — all data, no tenants/smsApk by default
- `MEMBER` — own `ownerId` records only, per-module flags

## Do not

- Use `cursor/` branch prefix (team policy)
- Add `Co-authored-by: Cursor`, `Made-with: Cursor`, or `git commit --trailer` (team policy)
- Commit `.env`, secrets, `*.tgz` deploy artifacts
- Set `SEED_ADMIN_FORCE_SYNC=true` in production without intent
- Skip `assertOwnsRecord` on member-scoped mutations

## Production

- URL: `https://flipkart.flightpath.co.in`
- VPS path: `/opt/platform/projects/flipkart-automation-suite`
- Compose: `/opt/platform/docker-compose.yml`
