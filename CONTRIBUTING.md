# Contributing

Thank you for contributing to the Flipkart Automation Suite.

## Quick start

**Windows:** `team\INSTALL.bat` then `team\PULL-AND-RUN.bat` (see `team\README.txt`).

```bash
git clone https://github.com/FlightPath-Infogain/flipkart-automation-suite.git
cd flipkart-automation-suite
npm ci
cp .env.example .env
npm run hooks:install
npm run db:push && npm run db:seed
npm run dev -w @flipkart/api -- --worker   # terminal 1
npm run dev -w @flipkart/web               # terminal 2
```

Open http://localhost:3000 — login `admin@flipkart-suite.local` / `Admin@12345`

**File map + bats:** [docs/TEAM_DEV_PLAYBOOK.md](docs/TEAM_DEV_PLAYBOOK.md)  
**Smoke EXE (local/VPS data):** `team\BUILD-EXE.bat` → `team\RUN-EXE.bat`

## Team workflow (lead + developers)

| Person | GitHub | Role |
|--------|--------|------|
| Virender Dhiman | @virrdhiman | Lead — merge, schema, deploy |
| Vishal | @Vishal-scripts | Checkout automation (bot, OTP, order worker) |
| Ritik | @Ritik0088 | Platform + Playwright scrapers (SuperCoin, tracking, invoices) |

See **[docs/TEAM_ROSTER_AND_ASSIGNMENTS.md](docs/TEAM_ROSTER_AND_ASSIGNMENTS.md)** for current tasks and remote setup.  
See **[docs/TEAM_WORKFLOW.md](docs/TEAM_WORKFLOW.md)** for PR process and daily rhythm.

**Quick setup (Windows):** `powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1`

Use **Node 20** (`nvm use` reads `.nvmrc`). Prefer `npm ci` over `npm install` when syncing with `main`.


## Branch workflow

1. `git pull origin main`
2. `git checkout -b feature/short-description`
3. Make changes + `npm run build`
4. `npm run docs:update` if you changed APIs, routes, schema, or packages
5. Commit with clear message
6. Push and open Pull Request (template provided)
7. Lead reviews → merge to `main`

## Code areas

| Path | Owner | Purpose |
|------|-------|---------|
| `packages/automation/src/flipkart-checkout-bot.ts` | Vishal | Checkout Playwright bot |
| `packages/automation/src/otp-session-manager.ts` | Vishal | OTP wait/resume |
| `packages/automation/src/crypto.ts` | Vishal | Card/gift decrypt |
| `packages/automation/src/supercoin-scraper.ts` | Ritik | SuperCoin scrape |
| `packages/automation/src/tracking-scraper.ts` | Ritik | Order tracking scrape |
| `packages/automation/src/invoice-parser.ts` | Ritik | Invoice PDF parse |
| `apps/api/src/worker.ts` | Vishal + Ritik | BullMQ handlers (coordinate on PR) |
| `apps/api/src/modules/` | Ritik | REST API feature modules |
| `apps/web/src/app/` + `features/` | Ritik | Dashboard pages |
| `desktop-client/` | Team | Smoke EXE (login + accounts) |
| `packages/database/prisma/` | Virender | Database schema |

## Full reference

- [docs/TEAM_WORKFLOW.md](docs/TEAM_WORKFLOW.md) — team process (automation dev + platform dev + lead)
- [docs/knowledge-base/README.md](docs/knowledge-base/README.md) — engineering knowledge base

## Do not commit

- `.env` files
- `node_modules/`
- Secrets or production credentials
