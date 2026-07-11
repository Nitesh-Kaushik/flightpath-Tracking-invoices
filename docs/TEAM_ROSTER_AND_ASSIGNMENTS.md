# Team roster & current assignments

**Repo:** https://github.com/FlightPath-Infogain/flipkart-automation-suite  
**Production:** https://flipkart.flightpath.co.in  
**Updated:** June 2026

---

## 1. People

| Name | GitHub | Role | Primary code |
|------|--------|------|----------------|
| **Virender Dhiman** | [@virrdhiman](https://github.com/virrdhiman) | Lead / integrator | Schema merges, PR approval, VPS deploy |
| **Vishal** | [@Vishal-scripts](https://github.com/Vishal-scripts) | **Checkout automation** | Checkout bot, OTP session, processing (T002, T003) |
| **Ritik** | [@Ritik0088](https://github.com/Ritik0088) | **Platform + accounts** | Accounts, Cards, Gift Cards, Coupons, Wallet, SuperCoins (T001, T009–T013) |
| **Garima** | *(add GitHub username)* | **Offers + inventory** | Offer engine, stock check (T004, T014) |
| **Nitesh** | *(add GitHub username)* | **Tracking + architecture** | Tracking, invoices, ADRs, sprint (T005–T008) |

**Full task list:** [TEAM_TASK_REGISTER.md](./TEAM_TASK_REGISTER.md) (T001–T014 → GitHub issues #17–#30)

Both developers have **write** access to the repo. They work on **feature branches** and open **Pull Requests** — they do not push directly to `main`.

---

## 2. Working remotely (no office / lead unavailable)

Everything runs from **GitHub `main`** — not from the lead’s laptop.

| What | How |
|------|-----|
| Source of truth | GitHub `main` branch |
| Get latest code | `git pull origin main` + `npm ci` |
| Run app locally | Docker Postgres + Redis on **each developer’s machine** (see [setup scripts](#4-one-command-local-setup)) |
| Share work | Feature branch → PR → CI must pass → lead merges (or lead merges from phone/GitHub when away) |
| Production deploy | Lead runs `scripts/deploy-to-vps.ps1` when ready — **not required for daily dev** |
| Secrets | Copy `.env.example` → `.env` locally; **never commit** `.env` or production passwords |
| Blocked on schema | Open PR draft + tag `@virrdhiman`; lead merges schema in a separate PR first |

**When the lead is not in office:** Vishal and Ritik keep opening PRs. CI runs on GitHub automatically. Lead reviews and merges when available. Merged code is on `main` for everyone to pull — no dependency on the lead’s Windows PC being online.

---

## 3. Sprint assignments (T001–T014)

Track progress in [TEAM_TASK_REGISTER.md](./TEAM_TASK_REGISTER.md) and GitHub Issues:

| Task | Issue | Assignee | Module | Status |
|------|-------|----------|--------|--------|
| T001 | [#17](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/17) | Ritik | Flipkart Accounts | ✅ COMPLETED |
| T002 | [#18](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/18) | Vishal | Checkout | Open |
| T003 | [#19](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/19) | Vishal | Processing | Open |
| T004 | [#20](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/20) | Garima | Offers | Open |
| T005 | [#21](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/21) | Nitesh | Order Tracking | Open |
| T006 | [#22](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/22) | Nitesh | Invoices | Open |
| T007 | [#23](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/23) | Nitesh | Architecture | Open |
| T008 | [#24](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/24) | Nitesh | Leadership | Open |
| T009 | [#25](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/25) | Ritik | Cards | ✅ COMPLETED |
| T010 | [#26](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/26) | Ritik | Gift Cards | ✅ COMPLETED |
| T011 | [#27](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/27) | Ritik | Coupons | ✅ COMPLETED |
| T012 | [#28](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/28) | Ritik | Wallet | ✅ COMPLETED |
| T013 | [#29](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/29) | Ritik | Super Coins | ✅ COMPLETED |
| T014 | [#30](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/30) | Garima | Stock / optimisation | Open |

### Legacy issues (closed 2026-07-11)

| Old issue | Replaced by | Status |
|-----------|-------------|--------|
| [#4](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/4) | T001 | ✅ Closed |
| [#1](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/1) | T013 | ✅ Closed |
| [#2](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/2) | T005 | Still open (Nitesh) |
| [#3](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/3) | T002 | Still open (Vishal) |
| [#5](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/5) | T011 + T013 | ✅ Closed |

Labels: `automation` / `platform` / `scrapers` / `sprint-1`

### Playwright module ownership

| Module | File | Owner |
|--------|------|-------|
| Checkout bot | `flipkart-checkout-bot.ts` | Vishal |
| OTP session | `otp-session-manager.ts` | Vishal |
| Payment crypto | `crypto.ts` | Vishal |
| SuperCoin scraper | `supercoin-scraper.ts` | **Ritik** |
| Tracking scraper | `tracking-scraper.ts` | **Ritik** |
| Invoice parser | `invoice-parser.ts` | **Ritik** |

### Vishal (@Vishal-scripts) — Checkout automation

| # | Task | Branch suggestion | Key files |
|---|------|-------------------|-----------|
| V3 | **Checkout session restore** — verify `storageState` save/restore; document test steps in KB | `fix/checkout-session-restore` | `packages/automation/src/flipkart-checkout-bot.ts`, `otp-session-manager.ts` |

**Local test:**

```bash
docker compose up -d postgres redis
npm run dev -w @flipkart/api -- --worker
```

### Ritik (@Ritik0088) — Platform + Playwright scrapers

| # | Task | Branch suggestion | Key files |
|---|------|-------------------|-----------|
| **R0** | **Flipkart Accounts tab working** — edit modal, status, import feedback, error handling | `feature/accounts-tab-crud` | `apps/web/src/app/workspace/accounts/page.tsx`, `apps/api/src/modules/accounts/` |
| V1 | **SuperCoin scraper hardening** | `feature/supercoin-worker-hardening` | `supercoin-scraper.ts`, `worker.ts` |
| V2 | **`tracking-sync` queue** | `feature/tracking-sync-worker` | `tracking-scraper.ts`, `tracking-queue.ts` |
| R3 | **Coupons SuperCoin UX** | `feature/supercoin-fetch-ux` | coupons page + `apps/api/src/modules/coupons/` |

**Start with R0 (#4)** before scraper work. Member tenant assignment is backlog (after accounts tab is stable).

---

## 4. One-command local setup

**Windows team (easiest):** use the `team/` folder in the repo:

| Script | When |
|--------|------|
| `team\INSTALL.bat` | First time on a PC |
| `team\PULL-AND-RUN.bat` | Every work day — pull + run app |
| `team\PUSH.bat` | When done — build, commit, push, open PR |

See `team\README.txt`.

**Windows (manual):**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1
```

**macOS / Linux (Ritik or remote hires):**

```bash
chmod +x scripts/setup-dev.sh
./scripts/setup-dev.sh
```

Then start dev:

```bash
# Terminal 1 — API (+ worker if automation)
npm run dev -w @flipkart/api -- --worker

# Terminal 2 — Web
npm run dev -w @flipkart/web
```

Login: http://localhost:3000 — `admin@flipkart-suite.local` / `Admin@12345`

Full details: [TEAM_WORKFLOW.md](./TEAM_WORKFLOW.md) · [DEVELOPER-ONBOARDING.md](./knowledge-base/11-people/DEVELOPER-ONBOARDING.md)

---

## 5. Git workflow (every developer)

```bash
git clone https://github.com/FlightPath-Infogain/flipkart-automation-suite.git
cd flipkart-automation-suite
git checkout main
git pull origin main

git checkout -b feature/your-task-name
# ... edit ...
npm run build
npm run docs:update    # if APIs/routes/schema changed
git push -u origin feature/your-task-name
```

Open PR on GitHub → assign reviewer **@virrdhiman** → wait for green CI.

---

## 6. Lead checklist (one-time GitHub settings)

Do these in GitHub repo **Settings** (lead only):

1. **Branches** → Add rule for `main`: require PR, require status check `build`, no direct push (optional but recommended).
2. **Collaborators** — already added: Ritik0088, Vishal-scripts (write).
3. Tell both devs to **watch** the repo (Notifications → watch) for PR review requests.

---

## 7. Communication

| Channel | Use for |
|---------|---------|
| GitHub PR comments | Code review, questions on a change |
| GitHub Issues | Task status, blockers, assignee |
| WhatsApp / Slack (your choice) | Urgent blockers only |

**Standup (async):** Post in a shared chat or issue comment — *yesterday / today / blocked* — 3 lines each.
