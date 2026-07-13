# Team Workflow — Lead + 2 Developers

**Repo:** [flipkart-automation-suite](https://github.com/FlightPath-Infogain/flipkart-automation-suite)  
**Production:** https://flipkart.flightpath.co.in  
**Model:** GitHub Flow (feature branch → PR → `main` → VPS deploy)  
**Roster & sprint tasks:** [TEAM_ROSTER_AND_ASSIGNMENTS.md](./TEAM_ROSTER_AND_ASSIGNMENTS.md)  
**Dependency graph & git forks:** [DEPENDENCY_AND_GIT_WORKFLOW.md](./DEPENDENCY_AND_GIT_WORKFLOW.md)

---

## 1. Team structure (3 people total)

| Role | Person | GitHub | Responsibility |
|------|--------|--------|----------------|
| **Lead / integrator** | Virender Dhiman | [@virrdhiman](https://github.com/virrdhiman) | Approve schema, merge PRs, resolve conflicts, deploy VPS, own `main` health |
| **Checkout automation** | Vishal | [@Vishal-scripts](https://github.com/Vishal-scripts) | Checkout bot, OTP session, crypto, order-runs queue |
| **Platform + scrapers** | Ritik | [@Ritik0088](https://github.com/Ritik0088) | API, web UI, SuperCoin/tracking/invoice Playwright scrapers |

When load is uneven, both devs can help — but **Vishal owns checkout bot**, **Ritik owns scrapers + platform UI/API**, and **only the lead merges `schema.prisma`**.

### Ownership map

```
packages/database/prisma/              → Lead merges only
packages/automation/
  flipkart-checkout-bot.ts             → Vishal
  otp-session-manager.ts, crypto.ts  → Vishal
  supercoin-scraper.ts                 → Ritik
  tracking-scraper.ts                  → Ritik
  invoice-parser.ts                    → Ritik
apps/api/src/jobs/worker.ts            → Both (Vishal: order-runs; Ritik: scraper jobs)
apps/api/src/jobs/queues/supercoin-queue.ts → Ritik
apps/api/src/modules/<feature>/        → Ritik (primary) — one folder per API domain
apps/web/                              → Ritik (primary)
docs/knowledge-base/                   → Whoever changes the feature
scripts/deploy-to-vps.ps1              → Lead only
```

**Playwright local test:** run API with `--worker` (required for Vishal checkout + Ritik scrapers):

```bash
npm run dev -w @flipkart/api -- --worker
```

See [AUTOMATION-PACKAGE.md](knowledge-base/06-automation/AUTOMATION-PACKAGE.md) and module docs under `05-modules/`.

### RACI (2-dev team)

| Area | Lead (Virender) | Vishal (checkout) | Ritik (platform + scrapers) |
|------|:---------------:|:-----------------:|:---------------------------:|
| Prisma schema | **A** | C | C |
| Checkout bot / OTP | I | **R** | I |
| Playwright scrapers | I | I | **R** |
| BullMQ scraper jobs | I | C | **R** |
| Order-runs worker | I | **R** | C |
| REST API routes | C | C | **R** |
| Dashboard UI | C | I | **R** |
| PR review | **A** | C | C |
| VPS deploy | **R** | I | I |

**R** = does the work · **A** = approves/merges · **C** = consulted · **I** = informed

---

## 2. Daily rhythm

### Windows (recommended)

| When | Bat |
|------|-----|
| Start of day | `team\PULL-AND-RUN.bat` |
| DB down (`localhost:5432`) | `team\START-DB.bat` |
| Sync `main` into feature branch | `team\MERGE.bat` |
| Ship | `team\PUSH.bat` |
| Smoke Local/VPS / full EXE | `team\RUN-EXE.bat` / `BUILD-EXE.bat` |
| Lead: git + VPS | `team\UPLOAD-GIT-VPS.bat` |

Details: [TEAM_DEV_PLAYBOOK.md](./TEAM_DEV_PLAYBOOK.md) · `team\README.txt`

### Everyone (start of day, manual)

```bash
git checkout main
git pull origin main
npm ci                    # if package-lock.json changed since yesterday
npm run db:push           # if schema changed on main
npm run hooks:install     # ensure Cursor attribution hooks are active
```

### Start a task

```bash
git checkout -b feature/short-description
# examples: feature/tenant-user-assign, fix/tracking-export
```


### Before opening PR

```bash
npm run build
npm run docs:update       # validates KB structure
```

If you changed API or schema, update `docs/knowledge-base/` (see [MAINTENANCE.md](knowledge-base/MAINTENANCE.md)).

### Open PR → Lead reviews → Merge to `main`

### After merge (everyone)

```bash
git checkout main
git pull origin main
npm ci
npm run db:push           # if schema changed
npm run dev               # verify combined app locally
```

### Release (lead only)

```powershell
powershell -File scripts\deploy-to-vps.ps1
```

---

## 3. How work is assigned

Use **GitHub Issues** or a simple shared board (Notion / Excel):

| Column | Meaning |
|--------|---------|
| Backlog | Not started |
| Vishal | Checkout automation (bot, OTP) |
| Ritik | Platform + Playwright scrapers |
| In review | PR open |
| Done | Merged to `main` |

**Rule:** One active feature branch per developer. Pull `main` into your branch if it drifts:

```bash
git checkout feature/your-branch
git fetch origin
git merge origin/main
# fix conflicts, then npm run build
```

---

## 4. Local setup (identical on all 3 machines)

**Requirements:** Node 20, Docker Desktop, Git

**Quick setup:**

```powershell
# Windows
powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1
```

```bash
# macOS / Linux
./scripts/setup-dev.sh
```

**Manual setup:**

```bash
git clone https://github.com/FlightPath-Infogain/flipkart-automation-suite.git
cd flipkart-automation-suite
nvm use                 # reads .nvmrc → 20
npm ci
cp .env.example .env
```

Edit `.env` — local Postgres/Redis:

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/flipkart_suite
REDIS_URL=redis://127.0.0.1:6379
```

```bash
docker compose up -d postgres redis
npm run db:push && npm run db:seed
```

**Terminal 1 — API + worker:**

```bash
npm run dev -w @flipkart/api -- --worker
```

**Terminal 2 — Web:**

```bash
npm run dev -w @flipkart/web
```

Open http://localhost:3000 — `admin@flipkart-suite.local` / `Admin@12345`

This is the **same combined project** everyone tests after merges.

---

## 5. Dependencies stay in sync

| Rule | Why |
|------|-----|
| Single root `package-lock.json` | One truth for all workspaces |
| Use `npm ci` (not `npm install`) on clean sync | Exact versions |
| Add packages with workspace flag | e.g. `npm install zod -w @flipkart/api` |
| Commit lockfile in same PR as `package.json` change | Others get same deps |
| Node 20 only | Matches Docker / CI |

---

## 6. Coordination (automation ↔ platform)

### Order of work

1. **Lead** merges schema changes first when needed.
2. **Ritik** implements scrapers in `packages/automation` + scraper jobs in `worker.ts` + related API/UI.
3. **Vishal** implements checkout bot changes + order-runs worker.
4. Cross-cutting `worker.ts` changes — tag both in PR; lead merges.

### Scraper PR checklist (Ritik)

- [ ] `npm run build`
- [ ] Test with `npm run dev -w @flipkart/api -- --worker` + Redis + Chrome installed
- [ ] Update `docs/knowledge-base/06-automation/` or `05-modules/` doc

### Checkout PR checklist (Vishal)

- [ ] `npm run build` (includes `@flipkart/automation`)
- [ ] Test with `npm run dev -w @flipkart/api -- --worker` + Redis running
- [ ] Update `docs/knowledge-base/06-automation/` or relevant `05-modules/` doc
- [ ] Note any new env vars in PR (never commit `.env`)

### Schema change checklist (lead)

- [ ] `npm run db:push` locally
- [ ] `npm run build`
- [ ] Update `docs/knowledge-base/03-database/`
- [ ] Notify both devs in PR / chat: “pull and db:push”

---

## 7. CI (automatic on GitHub)

Every push to `main` and every PR runs:

- `npm ci`
- `npm run build`
- Prisma validate
- Knowledge base structure check

**Do not merge** if CI is red. Fix on the same branch and push again.

---

## 8. PR checklist (copy for reviewers)

- [ ] Builds locally and on CI
- [ ] No `.env` or secrets committed
- [ ] RBAC: members still scoped by `ownerId` if touching routes
- [ ] Schema change documented and coordinated
- [ ] Smoke test steps in PR description

---

## 9. Example 2-week split

| Week | Vishal (checkout) | Ritik (scrapers + platform) | Lead |
|------|-------------------|----------------------------|------|
| 1 | Checkout session restore (#3) | **Flipkart Accounts tab (#4)** | Review + merge |
| 2 | Order bot OTP reliability | SuperCoin (#1) + tracking-sync (#2) | VPS deploy |

---

## 10. Quick reference

| Question | Answer |
|----------|--------|
| Package / git dependency graph? | [DEPENDENCY_AND_GIT_WORKFLOW.md](./DEPENDENCY_AND_GIT_WORKFLOW.md) |
| Where is source of truth? | GitHub `main` |
| How do I get latest combined code? | `git pull origin main` + `npm ci` |
| Who deploys production? | Lead only |
| Who owns schema? | Lead merges |
| Full onboarding | [knowledge-base/11-people/DEVELOPER-ONBOARDING.md](knowledge-base/11-people/DEVELOPER-ONBOARDING.md) |
| Git rules | [knowledge-base/10-engineering/GIT-WORKFLOW.md](knowledge-base/10-engineering/GIT-WORKFLOW.md) |

---

## 11. Communication (minimal process)

- **Async:** GitHub PR comments for code
- **Sync:** 15 min twice a week — what merges today, who owns schema
- **Blocked:** Tag `@virrdhiman` on PR if schema or deploy needed

## 12. Remote work (lead not in office)

GitHub `main` is the hub — developers do **not** need the lead’s PC online.

1. Vishal / Ritik pull `main`, work on feature branches, open PRs.
2. **CI runs on GitHub** (build + Prisma validate + docs check).
3. Lead merges when available (can use GitHub web from anywhere).
4. Production deploy (`deploy-to-vps.ps1`) is separate from daily dev — only when releasing.

See [TEAM_ROSTER_AND_ASSIGNMENTS.md](./TEAM_ROSTER_AND_ASSIGNMENTS.md) for assigned tasks and setup scripts.

This is enough for a 2-developer team without heavy process overhead.
