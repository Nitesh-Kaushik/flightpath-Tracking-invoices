# Flipkart Suite — Desktop Operator Client

## What it is

A Windows EXE that opens the **same Flipkart dashboard** as the website inside a native window.

| Concern | Behavior |
|---------|----------|
| UI | Identical to `apps/web` (Accounts, Checkout, Tracking, Gift Cards, …) |
| Login | Member / Admin credentials from **Management → Members** |
| Data | Always on the **server** (Local Postgres or VPS) — not a separate EXE database |
| RBAC | **Admin** sees all rows; **Member** sees only `ownerId = self` |
| Automation | Playwright runs on the machine that hosts the API (Local PC or VPS) |

## Build & run

| Step | Command |
|------|---------|
| Install deps | `pip install -r desktop-client/requirements.txt` |
| Run (dev) | `python desktop-client/main.py` or `team\RUN-EXE.bat` |
| Build EXE | `team\BUILD-EXE.bat` → `team\dist\FlipkartSuite.exe` |

## Targets

| Preset | Web | API |
|--------|-----|-----|
| VPS | https://flipkart.flightpath.co.in | https://api.flipkart.flightpath.co.in |
| Local | http://127.0.0.1:3000 | http://127.0.0.1:4000 |

Local needs `team\PULL-AND-RUN.bat` first.

## API helpers (shell / future agent)

- `GET /api/desktop/bootstrap` — user + allowed modules  
- `GET /api/desktop/sync` — scoped counts + recent accounts  

## Files

| File | Role |
|------|------|
| `main.py` | Launcher + WebView shell |
| `config.py` | `%APPDATA%/FlipkartSuite/config.json` |
| `api_client.py` | Optional REST helpers |
| `smoke_client.py` | Alias → `main.py` |

Architecture roadmap: `docs/DESKTOP_CLIENT_EXE.md`
