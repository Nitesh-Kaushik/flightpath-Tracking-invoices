FLIPKART SUITE - TEAM WINDOWS SCRIPTS
=====================================

ONE REPO ONLY (source of truth):
  https://github.com/FlightPath-Infogain/flipkart-automation-suite

Do NOT use old folders under Programs\_discontinued\ or legacy
secondary\ scripts — those are retired.

API code lives in modules (example Accounts):
  apps/api/src/modules/accounts/
  apps/web/src/app/workspace/accounts/page.tsx
  apps/web/src/features/workspace/accounts/

--------------------------------------------------
FIRST TIME (once per PC)
--------------------------------------------------
  1. Install: Git, Node 20 LTS, Docker Desktop (start Docker first)
  2. Optional for EXE: Python 3.11+ (Add to PATH)
  3. Clone repo OR open existing clone
  4. Double-click: team\INSTALL.bat

--------------------------------------------------
EVERY WORK DAY
--------------------------------------------------
  team\PULL-AND-RUN.bat
    -> pull/merge main, start Postgres+Redis, db:push, open app

  If only DB is down:
  team\START-DB.bat
    -> docker compose up postgres/redis + npm run db:push
    -> fixes "Can't reach database server at localhost:5432"

  Before coding on a feature branch:
  team\MERGE.bat
    -> merge origin/main into YOUR branch (not GitHub PR merge)

--------------------------------------------------
WHEN FINISHED CODING
--------------------------------------------------
  team\PUSH.bat
    -> build, commit, push branch, open PR page
    -> assign reviewer @virrdhiman
    -> Never push to main (script blocks it)

  Lead merges the PR on GitHub, then deploys:
    powershell -File scripts\deploy-to-vps.ps1

--------------------------------------------------
TEST LOCAL + VPS DATA (smoke EXE)
--------------------------------------------------
  team\BUILD-EXE.bat   -> builds FlipkartSuite-Smoke.exe
  team\RUN-EXE.bat     -> run EXE (or Python if EXE not built yet)

  In the UI pick:
    Local API  -> http://127.0.0.1:4000   (need PULL-AND-RUN first)
    VPS Web    -> https://flipkart.flightpath.co.in
  Then Login + Load accounts (checks Type column, data loading).

  Source: desktop-client\

--------------------------------------------------
LOGIN (local seed)
--------------------------------------------------
  admin@flipkart-suite.local / Admin@12345
  Web: http://localhost:3000
  API: http://localhost:4000

--------------------------------------------------
ACCOUNT TYPE COLUMN
--------------------------------------------------
  Gmail | Gmail Redirect | Domain Main | Rediff
  Auto-detected from email / domain_email / url on create+import.
  See: apps/api/src/shared/utils/account-type.ts

--------------------------------------------------
NO CURSOR TRACES IN GIT
--------------------------------------------------
  hooks:install enables .githooks which strip/block
  Co-authored-by: Cursor / Made-with: Cursor
  Also turn off Cursor Settings → Agents → Attribution

--------------------------------------------------
HOW TO CHANGE CODE (new joiners)
--------------------------------------------------
  Read: docs/TEAM_DEV_PLAYBOOK.md

YOUR TASKS: docs/TEAM_TASK_REGISTER.md
  Ritik   -> T001,T009-T013  COMPLETED (PR #31)
  Vishal  -> T002,T003      issues #18,#19
  Garima  -> T004,T014      issues #20,#30
  Nitesh  -> T005-T008      issues #21-24
  Lead    -> merge PRs + deploy-to-vps.ps1

RULES:
  - Never push directly to main
  - Schema (prisma) — lead merges only
  - Prefer team\*.bat over memorizing npm commands
