FLIPKART SUITE - TEAM WINDOWS SCRIPTS
=====================================

ONE REPO ONLY:
  https://github.com/FlightPath-Infogain/flipkart-automation-suite

FIRST TIME:  team\INSTALL.bat
DAILY:       team\PULL-AND-RUN.bat
DB DOWN:     team\START-DB.bat
MERGE MAIN:  team\MERGE.bat
PUSH PR:     team\PUSH.bat
LEAD UPLOAD: team\UPLOAD-GIT-VPS.bat   (git push + VPS deploy)

DESKTOP EXE (operators — full dashboard like the website):
  team\BUILD-EXE.bat
  team\RUN-EXE.bat
  - Same UI as apps/web (Accounts, Checkout, Tracking, Gift Cards, ...)
  - Login with Member/Admin credentials (Management → Members)
  - Data always on server (Local or VPS)
  - Admin sees all; Member sees only their rows
  Source: desktop-client\main.py
  API: GET /api/desktop/bootstrap , /api/desktop/sync

LOGIN (local): admin@flipkart-suite.local / Admin@12345
GUIDE: docs\TEAM_DEV_PLAYBOOK.md

RULES: never push main as team (use PR); no Cursor traces; schema = lead
