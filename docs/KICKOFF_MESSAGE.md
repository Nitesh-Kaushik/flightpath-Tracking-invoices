# Developer kickoff — copy & send

**Repo:** https://github.com/FlightPath-Infogain/flipkart-automation-suite  
**Lead:** Virender (@virrdhiman)  
**Docs:** [TEAM_ROSTER_AND_ASSIGNMENTS.md](./TEAM_ROSTER_AND_ASSIGNMENTS.md) · [TEAM_WORKFLOW.md](./TEAM_WORKFLOW.md)

---

## Message for both (WhatsApp / Slack)

```
Hi — you're set up on the Flipkart Automation Suite repo.

Repo: https://github.com/FlightPath-Infogain/flipkart-automation-suite

Setup (one time):
1. Install Git, Node 20, Docker Desktop
2. Double-click: team\INSTALL.bat  (in the repo after clone)
   OR clone repo then run team\INSTALL.bat
3. Every day: team\PULL-AND-RUN.bat
4. When done: team\PUSH.bat  → opens Pull Request page

Manual setup (alternative):

How to deliver work:
- Never push to main directly
- git checkout -b feature/your-task
- npm run build before PR
- Open Pull Request → assign @virrdhiman as reviewer
- Link your GitHub issue in the PR (e.g. Closes #4)

Full guide: docs/TEAM_ROSTER_AND_ASSIGNMENTS.md in the repo.
```

---

## Message for Vishal (@Vishal-scripts)

```
Hi Vishal — checkout automation is yours.

Your Sprint 1 task:
→ Issue #3: Checkout session restore
https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/3

You own:
- packages/automation/src/flipkart-checkout-bot.ts
- packages/automation/src/otp-session-manager.ts
- packages/automation/src/crypto.ts
- order-runs worker in apps/api/src/worker.ts

Branch: fix/checkout-session-restore

Start after setup (see shared message). Open PR when npm run build passes.
```

---

## Message for Ritik (@Ritik0088)

```
Hi Ritik — platform + Playwright scrapers are yours.

Suggested order:
1. Issue #4 — Flipkart Accounts tab (edit, import, errors) — **START HERE**
   https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/4
2. Issue #1 — SuperCoin scraper hardening
3. Issue #2 — tracking-sync worker
4. Issue #5 — SuperCoin fetch UX on coupons page

Branch for first task: feature/accounts-tab-crud

Open PR → assign @virrdhiman. Link issue (Closes #4).
```

---

## Lead checklist

- [x] Collaborators: Ritik0088, Vishal-scripts (write)
- [x] Issues #1–#5 created and assigned
- [ ] Ask both to **Watch** the repo on GitHub (Notifications)
- [ ] Optional: GitHub → Settings → Branches → protect `main` (require PR + CI)
