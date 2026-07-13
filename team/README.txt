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

DESKTOP EXE + LOCAL LOGIN AGENT:
  team\BUILD-EXE.bat
  team\RUN-EXE.bat          opens dashboard + starts local agent
  team\RUN-LOCAL-AGENT.bat  agent only (Chrome on this PC)

  VPS Login is QUEUED for the agent — not run on the server.
  Enter Member credentials in the EXE launcher.

LOGIN (local): admin@flipkart-suite.local / Admin@12345
GUIDE: docs\TEAM_DEV_PLAYBOOK.md

RULES: never push main as team (use PR); no Cursor traces; schema = lead
