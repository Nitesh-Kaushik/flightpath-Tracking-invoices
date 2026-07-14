FLIPKART SUITE - TEAM WINDOWS SCRIPTS
=====================================

ONE REPO ONLY:
  https://github.com/FlightPath-Infogain/flipkart-automation-suite

FIRST TIME:  team\INSTALL.bat
DAILY DEV:   team\PULL-AND-RUN.bat   → local Postgres + local Chrome
DB DOWN:     team\START-DB.bat
MERGE MAIN:  team\MERGE.bat
PUSH PR:     team\PUSH.bat
LEAD UPLOAD: team\UPLOAD-GIT-VPS.bat   (git push + VPS deploy)

TWO OPERATING MODES
-------------------
1) Local repo (PULL-AND-RUN)
   - Your own DB + services on this PC
   - Login / gift / SuperCoin / checkout / tracking Run on this PC
   - Good for development + verifying records update

2) EXE or https://flipkart.flightpath.co.in
   - Data on VPS (Admin sees all; Member sees own)
   - Playwright on YOUR PC via desktop-agent
   - Status syncs to server (portal + EXE)
   - Export / invoice files save on THIS PC only

DESKTOP EXE + LOCAL AGENT:
  team\BUILD-EXE.bat
  team\RUN-EXE.bat          ← opens same UI as VPS + starts local agent
  team\RUN-LOCAL-AGENT.bat  ← agent only (Chrome on this PC)

  VPS never runs Flipkart Chromium for members (LOGIN_EXECUTION=agent).
  Accounts: Login + "Refresh status"
  Checkout / Tracking Sync: optional databaseUrl in agent.json

VISHAL MERGE NOTES: docs\MERGE_VISHAL_SENIOR_MAIN.md
LOGIN (local): admin@flipkart-suite.local / Admin@12345
GUIDE: docs\TEAM_DEV_PLAYBOOK.md | docs\DESKTOP_CLIENT_EXE.md

RULES: never push main as team (use PR); no Cursor traces; schema = lead

BATS: do NOT edit bats for every feature change — only when workflow/scripts change.
      PULL-AND-RUN already pulls latest code from GitHub.
THEME: light UI (globals.css) — same on local, git, VPS after deploy.
