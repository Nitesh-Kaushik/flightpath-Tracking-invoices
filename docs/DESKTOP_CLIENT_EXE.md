**Status:** Phase 2.1 — Vishal checkout/tracking sync merged with local agent (2026-07-13)

See also: [MERGE_VISHAL_SENIOR_MAIN.md](MERGE_VISHAL_SENIOR_MAIN.md)

**Now:**  
- EXE opens the **same** web dashboard as VPS (no separate Tk login UI by default)  
- `team\RUN-EXE.bat` starts `desktop-agent` + WebView/EXE  
- **All Playwright ops queue to `apps/desktop-agent`** on the operator PC:  
  `LOGIN` · `REFRESH_BALANCES` · `ADD_GIFT_CARD` · `CHECKOUT` · `TRACKING_SCRAPE` · `TRACKING_SYNC`  
- VPS: `LOGIN_EXECUTION=agent` + `NODE_ENV=production` (Chromium must not run on VPS RAM)  
- Vishal: Instamail OTP + Tracking Sync (See All Updates) + buy-now / address checkout  
- Login / gift / SuperCoin sync via `/api/desktop/persist-account`  
- Checkout / tracking need `databaseUrl` in `%APPDATA%\FlipkartSuite\agent.json`  
- Admin = all data; Member = own rows only  
- Accounts UI: **Refresh status** reloads login Status / Last Login  

**Modes:**  
| Mode | Data | Chrome |
|------|------|--------|
| `team\PULL-AND-RUN.bat` | Local Postgres | Local (API process) |
| EXE / production portal | VPS Postgres | Local agent |

**Run:** `team\RUN-EXE.bat` or `team\RUN-LOCAL-AGENT.bat`  

## 1. Goal

Give each operator a single **Windows EXE** that:

1. Logs in with credentials created in the **Flipkart admin panel** (`/management/members`).
2. Pulls assigned work from the VPS (accounts, orders, tracking, coupons).
3. Runs **local Playwright automation** (same patterns as existing Python scripts in the workspace).
4. Retrieves OTPs via the **SMS OTP platform** (`wait-key` / `wait-my` long-poll).
5. Pushes results back to the VPS (status, tracking rows, order outcomes).

Admin OTP tooling (`sms-otp-forwarder/admin-desktop`) remains separate — it manages OTP platform users, not Flipkart operations.

---

## 2. What Already Exists

| Component | Location | Reusable for EXE |
|-----------|----------|------------------|
| JWT auth (login / refresh / me) | `apps/api/src/routes/auth.ts` | Yes — same endpoints |
| Member CRUD + RBAC | `apps/api/src/routes/members.ts`, `MemberPermission` | Yes — admin creates EXE users |
| Socket.io live updates | `apps/api/src/socket.ts` | Optional — Python client can use `python-socketio` |
| OTP platform Python client | `sms-otp-forwarder/python/otp_platform.py` | Yes — embed `wait-key`, `login`, `wait-my` |
| OTP long-poll API | `GET /v1/otp/wait?key=FP-…` | Yes — direct from EXE |
| Account ↔ OTP key field | `Account.otpKey` in Prisma schema | Yes — admin links FP key per account |
| Local Playwright scripts | `Flipkart_Login/`, `Gift_card/`, `Flipkart orders and tracking/` | Yes — port logic into shared package |
| PyInstaller EXE precedent | `sms-otp-forwarder/admin-desktop/build-exe.bat` | Yes — same packaging approach |
| VPS workers (BullMQ) | `apps/api/src/worker.ts` | Alternative path — server-side automation, EXE as thin client only |

---

## 3. Recommended EXE Tech Stack

### Pick: **Python 3.11 + Tkinter (or CustomTkinter) + Playwright + PyInstaller**

| Option | Verdict |
|--------|---------|
| **PyInstaller + Python** | **Recommended.** Matches existing Playwright scripts, OTP CLI, and admin-desktop packaging. Fastest path to MVP. |
| Electron | Heavy (~150 MB+), duplicates Next.js UI; only worth it if you need pixel-perfect web parity. |
| Tauri + React | Good long-term UI, but new codebase; no Playwright integration out of the box. |
| .NET (WPF/MAUI) | No existing automation code; full rewrite of login/tracking flows. |

**Bundle contents:**

- `desktop-client/` Python package (new)
- Playwright Chromium (installed on first run or bundled via `playwright install chromium`)
- PyInstaller `--onefile` or `--onedir` (prefer **onedir** for Playwright binary size)

---

## 4. Architecture Diagram

```mermaid
flowchart TB
    subgraph Admin["Admin (Browser)"]
        WEB[Next.js Dashboard]
    end

    subgraph Desktop["Operator PC — Windows EXE"]
        GUI[Tkinter UI]
        SYNC[Sync Engine + Local SQLite]
        AUTO[Playwright Runner]
        OTPC[OTP Client embedded from otp_platform.py]
    end

    subgraph VPS["Ubuntu VPS"]
        FK_API[flipkart-api :4000]
        OTP_API[otp-api :5055]
        PG[(PostgreSQL)]
        RD[(Redis)]
    end

    subgraph Mobile
        APK[Android SMS APK]
    end

    WEB -->|POST /api/members| FK_API
    WEB -->|CRUD accounts/orders| FK_API
    FK_API --> PG
    FK_API --> RD

    GUI -->|POST /api/auth/login| FK_API
    SYNC <-->|GET/POST /api/desktop/sync| FK_API
    AUTO -->|read work queue| SYNC
    AUTO -->|PATCH status/tracking| FK_API

    OTPC -->|GET /v1/otp/wait?key=FP-…| OTP_API
    APK -->|POST /v1/otp/in| OTP_API
    OTP_API --> PG

    AUTO -.->|optional proxy| FK_API
    FK_API -.->|GET /api/desktop/otp/wait| OTP_API
```

---

## 5. Auth Flow

```mermaid
sequenceDiagram
    participant Admin as Admin (Web)
    participant API as flipkart-api
    participant EXE as Desktop EXE

    Admin->>API: POST /api/members { email, password, permissions }
    Note over Admin,API: Operator gets flipkartAccounts, tracking, checkout flags

    EXE->>API: POST /api/auth/login { email, password }
    API-->>EXE: accessToken (15m), refreshToken (7d), user + permissions

    EXE->>EXE: Save tokens to %APPDATA%/FlipkartSuite/session.json

    loop Every API call
        EXE->>API: Authorization: Bearer accessToken
        alt 401 expired
            EXE->>API: POST /api/auth/refresh
            API-->>EXE: new token pair
        end
    end
```

**Notes:**

- EXE users are `User` rows with `role: MEMBER` — same table as web operators.
- OTP platform users are **separate** today. Link via `Account.otpKey` (FP-XXXX) set in admin, not by sharing OTP platform password with EXE.
- Optional Phase 2: single sign-on — create OTP platform user when creating member (API bridge).

---

## 6. Sync Model

### VPS → EXE (pull)

| Data | Existing endpoint | Desktop need |
|------|-------------------|--------------|
| Flipkart accounts | `GET /api/accounts` | Filter by operator assignment (new) |
| Coupons | `GET /api/coupons` | Same |
| Order runs (queued) | `GET /api/order-runs?status=QUEUED` | Desktop work queue filter (new) |
| Tracking | `GET /api/tracking/merged` | Incremental since `updatedAt` (new) |
| Settings | `GET /api/settings/*` | Same |

**Proposed:** `GET /api/desktop/sync?since=<iso8601>` returns a delta bundle:

```json
{
  "serverTime": "2026-06-24T12:00:00Z",
  "accounts": [],
  "orderRuns": [],
  "coupons": [],
  "tracking": [],
  "deletedIds": { "accounts": [], "orderRuns": [] }
}
```

### EXE → VPS (push)

| Data | Existing endpoint | Desktop need |
|------|-------------------|--------------|
| Account status / last login | `PATCH /api/accounts/:id` | Yes |
| Order run progress | `PATCH /api/order-runs/:id` (partial) | May need new fields |
| Tracking scrape results | `POST /api/tracking/fast` or bulk | Bulk ingest endpoint (new) |
| OTP session manual submit | `POST /api/otp-sessions/:id/manual` | For manual_otp accounts |

**Proposed:** `POST /api/desktop/sync` with outbox batch from local SQLite.

### Transport

| Phase | Transport |
|-------|-----------|
| MVP | REST polling every 30–60s + push on job completion |
| Phase 2 | Socket.io subscription (`order:status`, `notification`) for instant queue updates |

---

## 7. OTP Flow

```mermaid
sequenceDiagram
    participant EXE as Playwright (EXE)
    participant FK as flipkart.com
    participant OTP as otp-api
    participant APK as Android APK

    EXE->>FK: Request OTP (email login)
    FK-->>APK: SMS with 6-digit OTP
    APK->>OTP: POST /v1/otp/in { channel, otp }
    EXE->>OTP: GET /v1/otp/wait?key=FP-ABC123&timeout=120&since=...
    OTP-->>EXE: { otp: "123456" }
    EXE->>FK: Enter OTP, continue automation
```

**Implementation options (MVP → hardened):**

1. **Direct (fastest):** EXE reads `Account.otpKey` from sync payload, calls OTP platform URL from config/env (`OTP_PLATFORM_URL`).
2. **Proxied (recommended for production):** `GET /api/desktop/otp/wait?accountId=…` on flipkart-api — validates JWT, resolves `otpKey`, long-polls OTP platform server-side. Hides OTP platform URL from client.

Reuse logic from `sms-otp-forwarder/python/otp_platform.py` → `cmd_wait_key()`.

For `manual_otp` accounts, show OTP input in EXE UI and POST to existing manual OTP session endpoint.

---

## 8. Offline / Reconnect Behavior

| Scenario | Behavior |
|----------|----------|
| Login while offline | Block — require initial online auth |
| Mid-sync disconnect | Finish current Playwright step; queue outbound writes to local **outbox** table |
| Read-only offline | Show last synced accounts/queue from SQLite cache |
| OTP while offline | Fail fast with clear error — OTP requires live OTP platform |
| Token expired offline | Queue refresh; retry on reconnect |
| Reconnect | Exponential backoff ping `/health`; flush outbox; full or delta sync |

Local store: `%APPDATA%/FlipkartSuite/cache.db` (SQLite via `sqlite3` stdlib).

---

## 9. Gap Analysis — Build vs Reuse

### Reuse as-is

- [x] `POST /api/auth/login`, `/refresh`, `/me`
- [x] Member creation in admin UI
- [x] CRUD routes for accounts, coupons, order-runs, tracking (permission-gated)
- [x] OTP platform `/v1/otp/wait`
- [x] Playwright login patterns from workspace scripts
- [x] PyInstaller build pipeline pattern

### Must build

| Item | Priority | Notes |
|------|----------|-------|
| `desktop-client/` Python app | P0 | Login UI, sync loop, job runner |
| `GET/POST /api/desktop/sync` | P0 | Delta sync + outbox |
| `GET /api/desktop/otp/wait` | P1 | Optional proxy; else configure OTP URL in EXE |
| Operator ↔ account assignment | P1 | `DesktopAssignment` table or `assignedUserId` on Account |
| `PATCH /api/order-runs/:id/status` for desktop | P1 | Progress from local runner |
| `POST /api/tracking/bulk` | P2 | Batch tracking upload from local scrape |
| PyInstaller spec + installer (Inno Setup) | P1 | Versioned releases |
| Auto-update check | P3 | `GET /api/desktop/releases/latest` |

### Not needed for MVP

- Electron/Tauri rewrite
- Unified OTP + Flipkart user database
- VPS Playwright workers (if desktop runs automation locally)

---

## 10. MVP Implementation Phases

### Phase 0 — Scaffold (3–5 days)

- Create `flipkart-automation-suite/apps/desktop-client/`:
  - `main.py` — Tkinter shell (login, status bar, sync indicator)
  - `api_client.py` — JWT session, refresh, wrapper around REST
  - `otp_client.py` — port from `otp_platform.py`
  - `config.py` — VPS URL from installer or `%APPDATA%` config
- PyInstaller spec + `build-exe.bat`
- Manual test against local API + OTP platform

### Phase 1 — Sync + read-only dashboard (1 week)

- Add `/api/desktop/sync` (backend)
- EXE: pull accounts + queued order runs; display in list view
- Account assignment model (admin assigns accounts to member)

### Phase 2 — Local Playwright runner (1–2 weeks)

- Port `login_to_flipkart` + OTP wait from `Flipkart_Login/flipkart_batch_login.py`
- Wire order run execution: login → checkout steps → push status to API
- Handle `manual_otp` flag in UI

### Phase 3 — Tracking sync (1 week)

- Port tracking scrape from `flipkart_orders_tracking.py`
- Bulk upload tracking rows
- Excel export optional (reuse API export)

### Phase 4 — Polish (ongoing)

- Socket.io for live queue
- Inno Setup installer with VPS URL prompt
- Auto-update, crash reporting, signed EXE

---

## 11. Starter Folder Layout

```
flipkart-automation-suite/
  apps/
    desktop-client/
      main.py              # Tkinter entry
      api_client.py        # flipkart-api JWT client
      otp_client.py        # OTP platform wait-key
      sync_engine.py       # pull/push + SQLite cache
      runner/
        flipkart_login.py  # Playwright (ported)
        order_run.py
      build-exe.bat
      FlipkartDesktop.spec
      requirements.txt     # playwright, customtkinter (optional)
```

---

## 12. Environment / Config (EXE)

| Key | Source | Example |
|-----|--------|---------|
| `FLIPKART_API_URL` | Installer first-run | `https://api.yourdomain.com` |
| `OTP_PLATFORM_URL` | Installer or API proxy | `https://otp.yourdomain.com` |
| Session tokens | `%APPDATA%/FlipkartSuite/session.json` | auto |
| Playwright profile | `%APPDATA%/FlipkartSuite/browser/` | per account storageState sync optional |

---

## 13. Security Checklist

- Store refresh token in `%APPDATA%` with Windows ACL (user-only)
- Never embed OTP platform admin credentials in EXE
- Use proxied OTP wait endpoint in production
- EXE receives account passwords only if member has `flipkartAccounts` permission — consider field-level encryption or OTP-only login (no stored FK password on desktop)
- Sign EXE with code-signing cert before wide distribution

---

## 14. Decision Log

| Decision | Choice | Rationale |
|----------|--------|-----------|
| EXE stack | Python + PyInstaller | Existing scripts, OTP CLI, admin-desktop precedent |
| Auth | Flipkart API JWT (members) | Already implemented; admin creates users |
| Automation location | Local Playwright on operator PC | Matches legacy Excel scripts; visible browser for CAPTCHA |
| OTP source | SMS OTP platform long-poll | Replaces webmail scraping in old scripts |
| Sync | REST delta + local outbox | Simple; Socket.io later |

---

## 15. Next Steps

1. Approve stack (Python/PyInstaller) and local-vs-VPS automation split.
2. Implement Phase 0 scaffold under `apps/desktop-client/`.
3. Add `DesktopAssignment` to Prisma + admin UI checkbox “Assign to operator”.
4. Implement `/api/desktop/sync` on flipkart-api.
5. Pilot with one operator: login → sync accounts → run login+OTP on one account.
