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

Config file: `%APPDATA%\FlipkartSuite\agent.json`

```json
{
  "apiUrl": "https://api.flipkart.flightpath.co.in",
  "email": "member@example.com",
  "password": "your-password",
  "label": "office-pc-1"
}
```
