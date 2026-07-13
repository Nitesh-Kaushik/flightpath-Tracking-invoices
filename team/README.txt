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
   - Login / gift / SuperCoin / checkout run Playwright here
   - Good for development

2) EXE or https://flipkart.flightpath.co.in
   - Data on VPS (Admin sees all; Member sees own)
   - Playwright runs on YOUR PC via desktop-agent (not on VPS)
   - Status / balances / orders sync back to server + show in portal and EXE
   - Export Excel / invoice downloads save on THIS PC only

DESKTOP EXE + LOCAL AGENT:
  team\BUILD-EXE.bat
  team\RUN-EXE.bat          dashboard + agent (Chrome on this PC)
  team\RUN-LOCAL-AGENT.bat  agent only

  Accounts tab: Login + "Refresh status" for current login Status.
  Checkout/tracking agent jobs may need agent.json "databaseUrl" = same Postgres as portal.

LOGIN (local): admin@flipkart-suite.local / Admin@12345
GUIDE: docs\TEAM_DEV_PLAYBOOK.md
       docs\DESKTOP_CLIENT_EXE.md

RULES: never push main as team (use PR); no Cursor traces; schema = lead
