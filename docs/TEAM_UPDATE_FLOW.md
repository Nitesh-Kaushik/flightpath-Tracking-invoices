# Lead: integrate team updates (do not break structure)

**Rule:** Do **not** rewrite remaining modules ahead of the team. Integrate **only after** a teammate opens a PR / pushes an update. Keep ownership, bats, and EXE/agent split unchanged unless the PR itself requires it.

## Flow

```mermaid
flowchart LR
  A[Teammate feature branch] --> B[PR to main]
  B --> C{Lead review}
  C -->|build OK + owner OK| D[Merge to main]
  C -->|conflicts / wrong area| E[Ask owner to fix]
  D --> F[Local: npm build smoke]
  F --> G[Optional: deploy VPS]
  G --> H[Agent logs + API logs]
```

### Daily / per-PR steps (lead)

1. `git fetch origin` — check open PRs (`gh pr list`).
2. Review **only that PR’s files** (do not drive-by refactor other modules).
3. Confirm owner map (see [TEAM_WORKFLOW.md](./TEAM_WORKFLOW.md)):
   - Vishal → checkout / tracking sync / OTP
   - Ritik → accounts login / gift / scrapers / web UI
   - Nitesh → invoice orders (when real feature lands)
   - Schema → lead only
4. Merge when `build` CI is green. Ignore unrelated auto-assign “run” noise if present.
5. Local smoke:
   ```bat
   git pull origin main
   npm run build -w @flipkart/automation
   npm run build -w @flipkart/api
   ```
6. Deploy only when production needs it: `team\UPLOAD-GIT-VPS.bat` or `scripts\deploy-to-vps.ps1`.
7. Do **not** edit `team\*.bat` unless the PR changes the workflow (new env, new agent step).

### Remaining modules (wait for team)

| Module | Status | Next owner update |
|--------|--------|-------------------|
| Checkout bot | Merged Vishal PR #34 | Further checkout fixes via new PR only |
| Tracking sync | Merged Vishal PR #34 | Same |
| Invoice orders | Scaffold only (PR #36) | Wait for Nitesh feature PR |
| Accounts / gift login | On main | Ritik PRs only |
| Desktop agent / EXE | On main | Lead if RAM/agent path changes |

### Task success / failure logs

| Where | Path / signal |
|-------|----------------|
| Operator PC (agent) | `%APPDATA%\FlipkartSuite\logs\tasks-YYYY-MM-DD.jsonl` |
| VPS API | Docker logs: lines `[desktop-job] SUCCESS|FAILURE …` |
| DB | `DesktopAutomationJob.status` + `error` + `resultJson` |

Do not invent parallel pipelines. One path: **PR → main → (optional) VPS**; Chrome stays on operator PC (`LOGIN_EXECUTION=agent`).
