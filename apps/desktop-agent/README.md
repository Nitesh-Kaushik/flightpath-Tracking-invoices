# Local Desktop Agent — Chrome on your PC, data on VPS

Production `POST /api/accounts/login` **queues** a job (does not open Chrome on the VPS).

This agent:

1. Logs in with your Member credentials  
2. Claims queued LOGIN jobs  
3. Runs Playwright **on this PC** (`HEADLESS=false`)  
4. Saves `storageState` / balances via `POST /api/desktop/persist-account`

## Run

```bat
team\RUN-LOCAL-AGENT.bat
```

Or FlipkartSuite.exe starts the agent when you open the VPS dashboard.

## Task logs (success / failure)

Each claimed job writes one JSON line to:

`%APPDATA%\FlipkartSuite\logs\tasks-YYYY-MM-DD.jsonl`

| `level` | Meaning |
|---------|---------|
| `info` | Job claimed |
| `success` | Completed; synced to API |
| `failure` | Error text + duration |

Also reported to the API (`DesktopAutomationJob`) and VPS API logs as `[desktop-job] SUCCESS|FAILURE …`.
