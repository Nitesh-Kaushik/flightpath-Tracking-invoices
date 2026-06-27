# Developer Onboarding Guide

**Goal:** Productive in 2 hours.  
**Team roster:** [TEAM_ROSTER_AND_ASSIGNMENTS.md](../../TEAM_ROSTER_AND_ASSIGNMENTS.md)

## Hour 0–0.5: Setup

```bash
git clone https://github.com/FlightPath-Infogain/flipkart-automation-suite.git
cd flipkart-automation-suite
```

**Windows:** `powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1`  
**macOS/Linux:** `chmod +x scripts/setup-dev.sh && ./scripts/setup-dev.sh`

Or manually:

```bash
cp .env.example .env
npm ci
docker compose up -d postgres redis
npm run db:push && npm run db:seed
npm run dev          # terminal 1 — add --worker for automation work
npm run dev -w @flipkart/web   # terminal 2
```

Login: `admin@flipkart-suite.local` / `Admin@12345` → http://localhost:3000

## Hour 0.5–1: Read

1. [AGENTS.md](../../AGENTS.md) — 5 min
2. [Solution Architecture](../02-architecture/SOLUTION-ARCHITECTURE.md) — 15 min
3. [Module Index](../05-modules/MODULE-INDEX.md) — skim 10 min

## Hour 1–1.5: Trace one flow

Follow checkout in code:
1. `apps/web/src/app/workspace/checkout/page.tsx` — form submit
2. `apps/api/src/routes/order-runs.ts` — POST handler
3. `apps/api/src/worker.ts` — job consumer
4. `packages/automation/src/flipkart-checkout-bot.ts` — execute()

## Hour 1.5–2: Make a safe change

Try: add a column to accounts export or fix a label in UI.

Checklist:
- [ ] `npm run build`
- [ ] Update relevant KB doc
- [ ] PR with test plan

## Key commands

| Command | Purpose |
|---------|---------|
| npm run build | Full compile |
| npm run db:push | Sync schema |
| npm run db:seed | Ensure super-admin |
| npx prisma studio -w @flipkart/database | DB GUI |

## Who to ask

| Topic | Doc |
|-------|-----|
| Deploy | DEPLOYMENT.md |
| RBAC bug | auth-rbac.md |
| Bot failure | checkout-order-runs.md, OPERATIONS-RUNBOOK.md |

## IDE setup

- TypeScript workspace root: repo root
- Prisma extension recommended
- ESLint from Next.js in web app
