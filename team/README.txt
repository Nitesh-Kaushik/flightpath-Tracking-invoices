FLIPKART SUITE - TEAM WINDOWS SCRIPTS
=====================================

ONE REPO ONLY (source of truth):
  https://github.com/FlightPath-Infogain/flipkart-automation-suite

Do NOT use old folders under Programs\_discontinued\ or legacy
secondary\ scripts — those are retired.

API code lives in modules (example for Ritik Issue #4):
  apps/api/src/modules/accounts/
  apps/web/src/app/workspace/accounts/page.tsx

FIRST TIME (once per PC):
  1. Install: Git, Node 20 LTS, Docker Desktop (start Docker first)
  2. Clone repo OR open existing clone
  3. Double-click: team\INSTALL.bat
     (works from inside the repo - no USERPROFILE folder needed)

EVERY WORK DAY:
  1. Double-click: PULL-AND-RUN.bat
     -> pulls latest code, starts database, opens app in browser

WHEN FINISHED CODING:
  1. Double-click: PUSH.bat
     -> builds, commits, pushes branch, opens PR page
  2. Create Pull Request -> assign @virrdhiman

YOUR TASKS (see docs/TEAM_TASK_REGISTER.md):
  Ritik   -> T001,T009-T013  COMPLETED (issues closed, PR #31)
  Vishal  -> T002,T003      issues #18,#19
  Garima  -> T004,T014      issues #20,#30
  Nitesh  -> T005-T008      issues #21-24
  Lead    -> merge PRs + deploy-to-vps.ps1

RULES:
  - Never push directly to main (PUSH.bat blocks this)
  - Login: admin@flipkart-suite.local / Admin@12345

Lead merges PRs. Production deploy is lead only.
