# Flipkart Suite — Desktop Operator Client

## What it is

A Windows window that shows the **same Flipkart dashboard** as https://flipkart.flightpath.co.in  
(Member/Admin login happens **inside that web UI** — not a separate Tk screen).

| Concern | Behavior |
|---------|----------|
| UI | Identical to VPS website (`apps/web`) |
| Suite login | Inside the embedded website |
| Data | Always on the **server** (VPS or Local Postgres) |
| Flipkart Account Login / Gift / Checkout Chrome | **This PC** via `apps/desktop-agent` |
| Why local Chrome | VPS RAM cannot host Chromium profiles for every member (N accounts × members) |

## Build & run

| Step | Command |
|------|---------|
| Build EXE | `team\BUILD-EXE.bat` → `team\dist\FlipkartSuite.exe` |
| Daily run | `team\RUN-EXE.bat` (starts agent + opens VPS UI) |
| Agent only | `team\RUN-LOCAL-AGENT.bat` |
| One-time agent credentials | First `RUN-EXE.bat` prompt, or `FlipkartSuite.exe --launcher` |

`RUN-EXE.bat` writes `%APPDATA%\FlipkartSuite\agent.json` once, then opens the VPS UI.

## Files

| File | Role |
|------|------|
| `main.py` | WebView shell (default = VPS UI; `--launcher` = optional setup) |
| `config.py` | `%APPDATA%/FlipkartSuite/config.json` |
| `api_client.py` | Optional REST helpers |

Architecture: `docs/DESKTOP_CLIENT_EXE.md`
