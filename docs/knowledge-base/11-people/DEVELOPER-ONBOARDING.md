# Developer Onboarding Guide

**Goal:** Productive in 2 hours.  
**Team roster:** [TEAM_ROSTER_AND_ASSIGNMENTS.md](../../TEAM_ROSTER_AND_ASSIGNMENTS.md)  
**How to change code (file map):** [TEAM_DEV_PLAYBOOK.md](../../TEAM_DEV_PLAYBOOK.md)  
**Windows bats:** `team/README.txt`

## Hour 0–0.5: Setup

```bash
git clone https://github.com/FlightPath-Infogain/flipkart-automation-suite.git
cd flipkart-automation-suite
```

**Windows (recommended):** double-click `team\INSTALL.bat`, then `team\PULL-AND-RUN.bat`  
**Or PowerShell:** `powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1`  
**macOS/Linux:** `chmod +x scripts/setup-dev.sh && ./scripts/setup-dev.sh`

Manual:

```bash
cp .env.example .env
npm ci
docker compose up -d postgres redis   # needs Docker Desktop running
npm run db:push && npm run db:seed
npm run hooks:install                 # strips Cursor commit attribution
npm run dev -w @flipkart/api -- --worker   # terminal 1
npm run dev -w @flipkart/web               # terminal 2
```

If `Can't reach database server at localhost:5432` → start Docker, then `team\START-DB.bat`.

Login: `admin@flipkart-suite.local` / `Admin@12345` → http://localhost:3000

## Hour 0.5–1: Read

1. [AGENTS.md](../../AGENTS.md) — 5 min  
2. [TEAM_DEV_PLAYBOOK.md](../../TEAM_DEV_PLAYBOOK.md) — 10 min (file map + bats)  
3. [Module Index](../05-modules/MODULE-INDEX.md) — skim 10 min  

## Hour 1–1.5: Trace one flow

**Accounts Type column (good first read):**

1. UI: `apps/web/src/features/workspace/accounts/AccountsTable.tsx`  
2. Resolve: `apps/api/src/shared/utils/account-type.ts`  
3. API: `apps/api/src/modules/accounts/accounts.service.ts`

**Login automation:**

1. `POST /api/accounts/login` → `accounts.service.ts` → `runAutomation(LOGIN)`  
2. `packages/automation/src/automation-runner.ts`  
3. `packages/automation/src/flipkart-account-login.ts`

## Hour 1.5–2: Make a safe change + smoke test

1. Create a feature branch (or let `team\PUSH.bat` create one)  
2. Tiny UI/label change or CSV import test  
3. Optional: `team\RUN-EXE.bat` — login Local + Load accounts  
4. `npm run build` → `team\PUSH.bat` → PR → @virrdhiman  

Checklist:

- [ ] `npm run build`  
- [ ] Update module README / KB if API or schema changed  
- [ ] No Cursor co-author lines in commit  
- [ ] PR with test plan  

## Key commands / bats

| Bat / command | Purpose |
|---------------|---------|
| `team\PULL-AND-RUN.bat` | Daily start |
| `team\START-DB.bat` | Postgres + `db:push` |
| `team\MERGE.bat` | Merge `main` into your branch |
| `team\PUSH.bat` | Build, commit, push, open PR |
| `team\BUILD-EXE.bat` / `RUN-EXE.bat` | Smoke EXE local/VPS |
| `npm run build` | Full compile |
| `npm run db:push` | Sync Prisma schema |

## Who to ask

| Topic | Doc / person |
|-------|----------------|
| Deploy | Lead + `DEPLOYMENT.md` |
| Checkout bot | Vishal |
| Accounts / UI / scrapers | Ritik |
| RBAC | `auth-rbac.md` |

## IDE setup

- TypeScript workspace root: repo root  
- Prisma extension recommended  
- Turn **off** Cursor Agents → Attribution (no Cursor traces in git)  
- After clone: `npm run hooks:install`  
