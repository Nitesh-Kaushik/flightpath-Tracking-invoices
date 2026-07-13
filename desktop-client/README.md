# Desktop Smoke Client (Phase 0)

**Goal:** Let the team verify **login + account data loading** against **local** and **VPS** without opening a browser.

| Action | Command |
|--------|---------|
| Run with Python | `team\RUN-EXE.bat` or `python desktop-client\smoke_client.py` |
| Build Windows EXE | `team\BUILD-EXE.bat` → `team\dist\FlipkartSuite-Smoke.exe` |

## Targets

| Preset | Base URL |
|--------|----------|
| Local API | `http://127.0.0.1:4000` |
| VPS Web | `https://flipkart.flightpath.co.in` |
| VPS API | `https://api.flipkart.flightpath.co.in` |

## What it calls

1. `POST /api/auth/login` → JWT  
2. `GET /api/accounts` → table (email, Type, status, mobile, otpKey)

Local API must be running (`team\PULL-AND-RUN.bat`). Playwright automation is **not** in this EXE yet — see `docs/DESKTOP_CLIENT_EXE.md` for full client plan.

## Files

| File | Role |
|------|------|
| `api_client.py` | HTTP helpers (stdlib urllib) |
| `smoke_client.py` | Tkinter UI |
| `requirements.txt` | Notes for PyInstaller |
