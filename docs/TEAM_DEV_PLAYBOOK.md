# Team Dev Playbook — how to change this project

**Audience:** new joiners (Ritik, Vishal, Garima, Nitesh, future hires)  
**Windows scripts:** `team\README.txt`  
**Full process:** [TEAM_WORKFLOW.md](./TEAM_WORKFLOW.md)  
**Lead integrate-after-team-PR:** [TEAM_UPDATE_FLOW.md](./TEAM_UPDATE_FLOW.md)  
**Layman system map (DB, APIs, deps):** [CURRENT_SYSTEM_OVERVIEW.md](./CURRENT_SYSTEM_OVERVIEW.md)

---

## 1. Daily loop (use bats)

| Step | Bat / command | What it does |
|------|---------------|--------------|
| Start day | `team\PULL-AND-RUN.bat` | Pull/merge `main`, Postgres+Redis, `db:push`, start API+Web |
| DB only down | `team\START-DB.bat` | Fix `localhost:5432` / `db:push` |
| Sync main into branch | `team\MERGE.bat` | `git merge origin/main` on your feature branch |
| Ship work | `team\PUSH.bat` | Build → commit → push → open PR URL |
| Full desktop EXE | `team\BUILD-EXE.bat` then `team\RUN-EXE.bat` | Same UI as website; data on server |
| Lead: git + VPS | `team\UPLOAD-GIT-VPS.bat` | Commit, push, deploy |
| Production | Lead only: `scripts\deploy-to-vps.ps1` | Tar deploy to VPS |

Login (local): `admin@flipkart-suite.local` / `Admin@12345`  
Web: http://localhost:3000 · API: http://localhost:4000

---

## 2. Where to edit (by feature)

| You want to change… | Primary files |
|---------------------|---------------|
| **Accounts UI** (table, Type column, import) | `apps/web/src/features/workspace/accounts/` — `AccountsTable.tsx`, `types.ts`, `use-accounts-page.ts`, `AccountCreateModal.tsx` |
| **Accounts API** | `apps/api/src/modules/accounts/` — `accounts.service.ts`, `.validators.ts`, `.repository.ts`, `.routes.ts` |
| **Account Type** (Gmail / Redirect / Domain Main / Rediff) | `apps/api/src/shared/utils/account-type.ts` + Prisma enum in `packages/database/prisma/schema.prisma` |
| **Login / Playwright** | `packages/automation/src/flipkart-account-login.ts`, `automation-runner.ts` |
| **Gift cards automation** | `packages/automation/src/flipkart-giftcard-add.ts` + `apps/api/src/modules/gift-cards/` |
| **Checkout bot** | `packages/automation/src/flipkart-checkout-bot.ts` (Vishal) |
| **SuperCoins / balances** | `packages/automation/src/account-balance-scraper.ts` + SuperCoins web feature |
| **Auth / JWT / members** | `apps/api/src/modules/auth/`, `apps/api/src/modules/members/` |
| **RBAC / ownership** | `apps/api/src/shared/services/rbac.ts`, `ownership.ts` |
| **Database schema** | `packages/database/prisma/schema.prisma` — **lead merges only** |
| **Dashboard pages (routes)** | `apps/web/src/app/workspace/*/page.tsx`, `apps/web/src/app/management/*/page.tsx` |
| **Env / secrets template** | `.env.example` (never commit `.env`) |
| **Desktop EXE** | `desktop-client/main.py` (full dashboard shell) |
| **Team scripts** | `team\*.bat`, `team\README.txt` |
| **Deploy** | `scripts/deploy-to-vps.ps1` (lead) |

Pattern for every API feature folder:

```
apps/api/src/modules/<feature>/
  <feature>.validators.ts   ← Zod input
  <feature>.repository.ts   ← Prisma
  <feature>.service.ts      ← business logic
  <feature>.controller.ts   ← HTTP
  <feature>.routes.ts       ← Express router
  README.md                 ← module notes for joiners
```

---

## 3. Branch → PR rules

1. Never commit on `main` — `PUSH.bat` creates a feature branch if needed.  
2. Name: `feature/short-description` or `fix/…`  
3. `npm run build` must pass (PUSH runs it).  
4. If you touched API/schema/docs: `npm run docs:update`  
5. Open PR → assign **@virrdhiman** → link issue (`Closes #NN`)  
6. **No Cursor traces** in commits — `.githooks` strips/blocks `Co-authored-by: Cursor` / `Made-with: Cursor`. Turn off Cursor Attribution in settings.  
7. Lead merges PR; lead deploys VPS.

---

## 4. Local vs VPS / EXE

| What | Local `PULL-AND-RUN` | EXE or production portal |
|------|----------------------|---------------------------|
| UI | http://localhost:3000 | EXE WebView or https://flipkart.flightpath.co.in |
| API / DB | localhost | VPS |
| Chrome | On this PC (API process) | On this PC via **desktop-agent** |
| Who sees data | Your local DB | Admin = all; Member = own |
| Exports / invoices | Download to this PC | Download to this PC |

Keep the agent running (`RUN-EXE` or `RUN-LOCAL-AGENT`) whenever you Login / refresh SuperCoins / add gift cards / checkout against VPS.  
Task success/failure lines append to `%APPDATA%\FlipkartSuite\logs\tasks-YYYY-MM-DD.jsonl`.  
Details: `docs/DESKTOP_CLIENT_EXE.md` · Lead merge flow: `docs/TEAM_UPDATE_FLOW.md`

### FAQ

**Do we change bat files on every code update?**  
No. Bats are only updated when the *workflow* changes (new script, new env var, new deploy step). Day-to-day feature work: pull → code → `PUSH.bat` / lead `UPLOAD-GIT-VPS.bat`. `PULL-AND-RUN.bat` already pulls latest code.

**Where does Chrome run vs where is data stored?**  
Local `PULL-AND-RUN`: Chrome + DB on your PC. EXE / production portal: data on VPS; Chrome on your PC via desktop-agent; Status / balances / orders sync to the server so portal and EXE both show updates.

**Cursor traces?**  
Already blocked by `.githooks` (`prepare-commit-msg` + `commit-msg`). Run `npm run hooks:install` after clone. Turn off Cursor Attribution in settings. Do not rewrite old history unless lead asks.

**UI theme**  
Light theme is default (`apps/web/src/app/globals.css`). Same CSS ships to local, GitHub, and VPS on deploy.

---

## 5. Account Type quick rules

| Signal | Type shown |
|--------|------------|
| `@gmail.com` / Google URL | **Gmail** |
| Gmail + custom `domain_email` / redirect | **Gmail Redirect** |
| Custom domain upload/import | **Domain Main** |
| `@rediffmail.com` / rediff URL | **Rediff** |

Implementation: `apps/api/src/shared/utils/account-type.ts`  
UI labels: `apps/web/src/features/workspace/accounts/types.ts` → `formatAccountType`

After schema change (e.g. new enum value): `team\START-DB.bat` or `npm run db:push`.

---

## 6. Comments & docs you should leave behind

- File header comment on non-trivial modules (who owns it, entry points).  
- Update `apps/api/src/modules/<feature>/README.md` when behavior changes.  
- Update `docs/knowledge-base/` when APIs or schema change (`npm run docs:update`).  
- Prefer explaining *why* in comments, not narrating every line.

---

## 7. Checklist before you ask for merge

- [ ] Feature branch, not `main`  
- [ ] `team\MERGE.bat` (or merge `origin/main`) done recently  
- [ ] `npm run build` green  
- [ ] Manual smoke: create/import one account; Type column correct  
- [ ] Optional: `team\RUN-EXE.bat` against Local  
- [ ] PR description + test plan + reviewer @virrdhiman  
- [ ] No `.env`, no secrets, no Cursor co-author lines  
