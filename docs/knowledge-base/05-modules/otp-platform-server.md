# Module: OTP Platform Server (sms-otp-forwarder)

**Repository:** `sms-otp-forwarder`  
**Production URL:** https://otp.flightpath.co.in  
**Runtime:** Node.js 18+, PM2 `otp-api`, port `5055`  
**Version:** Server 2.2.0 · APK 1.6.0 (build 9)

---

## 1. Business Purpose

Provide a **self-hosted, account-based SMS OTP relay** so distributed Windows PCs and Flipkart automation workers can receive login OTPs without sharing WiFi with phones. Each user gets a unique **OTP key** (`FP-XXXXXXXX`); phones forward SMS OTPs to the VPS; PCs poll by key from any network.

**Why it exists:** Flipkart checkout bots and manual operators need OTPs within seconds. Carrier SMS cannot reach headless servers. This service bridges phone SMS → HTTPS → automation scripts.

**Consumers:**
- Infogain OTP Forwarder Android APK (field phones)
- `python/get_otp.py` / admin **Get OTP code** snippets (PC automation)
- Flipkart Suite via `OTP_PLATFORM_URL` (account OTP key sync, admin login fallback)

---

## 2. Functional Overview

| Capability | Description |
|------------|-------------|
| User registration | Email or phone + password; auto-provision channel + OTP key |
| Phone bind | Login/register with `deviceId` links phone to account channel |
| SMS ingest | APK POSTs OTP to `/v1/otp/in` with webhook secret |
| OTP wait | Long-poll `GET /v1/otp/wait?key=FP-…` for PC scripts |
| Admin console | Users, Excel import, account settings, code samples |
| APK distribution | `/download/apk` signed release bundle |
| Credential mgmt | `PATCH /api/auth/credentials` (self) + admin `PATCH /api/users/:id` |

---

## 3. Technical Overview

| Layer | Technology |
|-------|------------|
| HTTP | Express 4 |
| Auth | Legacy unsigned JWT in header OR Firebase ID token |
| Storage | `local-json` (default) or Firestore |
| OTP cache | In-memory Map + TTL (`otp-store.js`) |
| Admin UI | Static `server/public/admin.html` |
| Android | Kotlin, `SmsOtpReceiver` BroadcastReceiver |

**Backend selection:** `FIREBASE_PROJECT_ID` set → Firestore; else JSON file at `server/data/otp-platform.json`.

---

## 4. Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients
        APK[Android APK]
        Admin[admin.html]
        PC[Python/Node/cURL]
        FK[Flipkart API]
    end

    subgraph Express[server/index.js]
        App[createApp]
        Auth[routes/auth.js]
        Users[routes/users.js]
        OTP[routes/otp.js]
        APKR[routes/apk.js]
        AdminR[routes/admin.js]
        Store[otp-store.js]
        DB[(db-json / Firestore)]
    end

    APK -->|POST /v1/otp/in + secret| OTP
    APK -->|POST /api/auth/login| Auth
    Admin --> Auth
    Admin --> Users
    Admin --> AdminR
    PC -->|GET /v1/otp/wait| OTP
    FK -->|OTP platform API| Auth
    OTP --> Store
    Auth --> DB
    Users --> DB
```

---

## 5. Database Tables Used

### Local JSON (`server/data/otp-platform.json`)

| Collection | Fields (conceptual) | Purpose |
|------------|---------------------|---------|
| `users[]` | id, email, phone, password_hash, role, otp_key, status, name | Accounts |
| `workstations[]` | code, channel, name, phone_device_id, status | Per-user SMS channels |

### Firestore (optional)

Mirrors same entities when Firebase enabled — see `server/db-firestore.js`.

### In-memory (not persisted)

| Store | Key | TTL |
|-------|-----|-----|
| OTP entries | `channel:deviceId` | `OTP_TTL_SECONDS` (default 300) |

---

## 6. APIs Used

### Public / webhook

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/health` | — | Liveness + counts |
| GET | `/download/apk` | — | Signed APK download |
| POST | `/v1/otp/in` | `X-Webhook-Secret` | APK forwards OTP |
| GET | `/v1/otp/wait` | — | Long-poll by `key` or `channel` |
| GET | `/v1/otp/latest` | — | Latest OTP if not expired |
| GET | `/v1/otp/key/:key` | — | Validate key → channel |

### Authenticated

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/api/auth/login` | — | Login + optional device bind |
| POST | `/api/auth/register` | — | Register (if allowed) |
| PATCH | `/api/auth/credentials` | Bearer | Self-service profile |
| GET | `/api/auth/me` | Bearer | Current user |
| GET/PATCH/DELETE | `/api/users/*` | Admin | User CRUD |
| POST | `/api/apk/bind` | Bearer | Link device → channel |
| GET | `/api/admin/code-samples` | Admin | Copy-paste OTP client code |
| GET | `/api/admin/config` | Admin | Server URLs + hints |

Full Flipkart-side OTP integration: see [otp-sms.md](otp-sms.md).

---

## 7. Folder Structure

```
sms-otp-forwarder/
├── app/                          # Android application
│   └── src/main/java/com/otpforwarder/
├── server/
│   ├── index.js                  # Bootstrap + listen
│   ├── app.js                    # Express app factory
│   ├── auth.js                   # JWT, login, middleware
│   ├── otp-store.js              # In-memory OTP TTL store
│   ├── otp-key.js                # FP- key generation/resolution
│   ├── bind-workstation.js       # Device bind logic
│   ├── workstation-provision.js  # Channel auto-create
│   ├── user-service.js           # createPlatformUser
│   ├── routes/
│   │   ├── auth.js
│   │   ├── users.js
│   │   ├── otp.js
│   │   ├── apk.js
│   │   ├── admin.js
│   │   └── workstations.js
│   ├── public/
│   │   ├── admin.html            # Admin SPA
│   │   └── install.html
│   ├── apk/Global-OTP-Forwarder.apk
│   └── data/otp-platform.json    # Local DB (gitignored on VPS)
├── python/
│   ├── get_otp.py                # Minimal wait client
│   └── otp_platform.py           # CLI suite
└── docs/knowledge-base/
```

---

## 8. File Responsibilities

| File | Responsibility |
|------|----------------|
| `index.js` | Load dotenv, bootstrap DB, start HTTP server |
| `app.js` | Mount routes, static files, global error handler, APK download |
| `auth.js` | Password verify, token sign/verify, `requireAuth`, `requireAdmin` |
| `otp-store.js` | `storeOtp`, `getOtp`, `getOtpAsync`, `requireSecret` middleware |
| `otp-key.js` | `generateOtpKey`, `ensureOtpKey`, `resolveChannelFromKey` |
| `routes/auth.js` | Login, register, credentials PATCH |
| `routes/otp.js` | Ingest, wait, latest, key lookup |
| `routes/admin.js` | Config, code-samples generator |
| `routes/users.js` | Admin user management + Excel |
| `public/admin.html` | Admin UI: users, account settings, Get OTP code |

---

## 9. Class / Function Reference

### `storeOtp({ otp, smsBody, sender, deviceId, channel, workstationCode })` — `otp-store.js`

| Parameter | Type | Description |
|-----------|------|-------------|
| otp | string | 4–8 digit code |
| channel | string | User channel id (from OTP key resolution) |
| **Returns** | object | `{ channel, otp, receivedAt, … }` |

**Errors:** Invalid OTP format rejected at route layer (400).

### `resolveChannelFromKey(key)` — `otp-key.js`

| Parameter | Type | Description |
|-----------|------|-------------|
| key | string | `FP-XXXXXXXX` |
| **Returns** | string \| null | Workstation channel or null if invalid/inactive |

### `GET /v1/otp/wait` — `routes/otp.js`

| Query | Default | Description |
|-------|---------|-------------|
| key | — | OTP key (preferred) |
| timeout | 120 | Max seconds (5–180) |
| since | 0 | Ignore OTPs before this ms timestamp |
| **Returns** | 200 + entry | OTP object |
| **Errors** | 408 | Timeout; 404 invalid key |

### `PATCH /api/auth/credentials` — `routes/auth.js`

| Body | Required | Notes |
|------|----------|-------|
| currentPassword | yes | Verified with bcrypt |
| newEmail, newPhone, newPassword, name | optional | 409 if email/phone taken |
| **Returns** | new accessToken + user | |

**Error handling:** try/catch → 500 with generic message; validation → 400/403/409.

### `buildCodeSamples(base, otpKey, timeout)` — `routes/admin.js`

Generates Python, Node, cURL, PowerShell, batch snippets for admin **Get OTP code** tab.

---

## 10. Sequence Diagram — Happy path

```mermaid
sequenceDiagram
    participant U as User PC
    participant A as Admin / Script
    participant S as otp-api
    participant P as Phone APK
    participant SMS as SMS carrier

    U->>A: Copy wait script (key FP-ABC)
    A->>S: GET /v1/otp/wait?key=FP-ABC
    Note over A,S: Long poll blocked
    SMS->>P: OTP SMS
    P->>S: POST /v1/otp/in (secret, channel)
    S-->>A: 200 { otp: "123456" }
    A->>U: Use OTP in automation
```

---

## 11. Flowchart — Android sign-in

```mermaid
flowchart TD
    Start[Open app] --> Perm{SMS permission?}
    Perm -->|no| Onboard[OnboardingActivity]
    Perm -->|yes| Main[MainActivity]
    Main --> Logged{Has token + secret?}
    Logged -->|no| AuthUI[Show login form]
    Logged -->|yes| Dash[Dashboard: phone, key, settings]
    AuthUI --> SignIn[Sign in / Register]
    SignIn --> Bind[Bind device + channel]
    Bind --> Dash
    Dash --> Auto[Auto-start listening]
    Auto --> BG[SmsOtpReceiver on SMS]
    BG --> POST[POST /v1/otp/in]
```

---

## 12. Business Rules

1. Each active user has exactly one `otp_key` (`FP-` + 8 chars).
2. OTP key maps 1:1 to a workstation **channel** for ingest/wait routing.
3. OTP TTL default 5 minutes; expired entries pruned from memory.
4. `ALLOW_PUBLIC_REGISTER=false` disables public registration (env).
5. Admin role required for user list, import, code-samples, workstation bulk.
6. APK must have `KEY_LISTENING=true` for SMS receiver to forward (auto after sign-in v1.6+).

---

## 13. Security Considerations

| Topic | Control |
|-------|---------|
| Webhook ingest | `X-Webhook-Secret` / `OTP_WEBHOOK_SECRET` |
| Admin API | Bearer token + `requireAdmin` |
| Passwords | bcrypt cost 10 |
| JWT | Legacy unsigned JWT (upgrade path: Firebase or signed JWT) |
| APK | Signed release; debug signing fallback in dev |
| PII | SMS body stored in memory only for TTL window |
| Rate limiting | Recommend nginx limit on `/v1/otp/in` (not in app yet) |

See [SECURITY-HANDBOOK.md](../09-security/SECURITY-HANDBOOK.md) for platform-wide policies.

---

## 14. Performance Considerations

- `/v1/otp/wait` holds connection up to `timeout` seconds — size worker connections accordingly (PM2 cluster = 1 recommended).
- In-memory store: single-process; restart clears pending OTPs.
- JSON DB: full-file rewrite on save — fine for &lt;1000 users; migrate to Firestore/Postgres at scale.

---

## 15. Logging Strategy

| Event | Where |
|-------|-------|
| OTP received | `console.log` in `routes/otp.js` |
| Auth/credential errors | `console.error` with route tag |
| APK forward failures | Android `Log.e` tag `SmsOtpForwarder` |
| PM2 logs | `pm2 logs otp-api` on VPS |

**Monitoring points:** `/health` (users, workstations, backend), PM2 status, nginx 5xx, APK download size (~1.55MB signed).

---

## 16. Common Failure Scenarios

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| App not installed (invalid package) | Unsigned APK | Rebuild with `build-apk.bat`; verify jarsigner |
| Login works but no OTP on PC | Listening off (v1.5) or wrong key | Upgrade APK v1.6+; verify key in admin |
| 408 on wait | Phone not forwarding / wrong channel | Check APK signed in, secret, channel |
| Admin invalid credentials | Password hash drift | `node scripts/reset-admin-password.js` on VPS |
| VPS behind git main | Tar deploy not run | `DEPLOY-UPDATE.bat` option 4 |

---

## 17. Troubleshooting Steps

1. `curl https://otp.flightpath.co.in/health` — expect `{ status: "ok" }`.
2. Verify APK file size ~1,548,989 bytes (signed).
3. Admin → user row → **Code** tab → test Python snippet locally.
4. On phone: confirm green “forwarding in background” (v1.6).
5. `pm2 logs otp-api` during SMS arrival — look for `[OTP] channel -> digits`.

---

## 18. Unit Testing Strategy

| Area | Approach |
|------|----------|
| `otp-key.js` | Test normalize, resolve, collision |
| `user-identity.js` | Phone/email normalization |
| `otp-store.js` | TTL expiry, channel keys |
| Routes | Supertest with mock db (future) |

**Current state:** Manual + integration; automated suite planned.

---

## 19. Integration Testing Strategy

1. Register test user via API.
2. POST mock OTP to `/v1/otp/in` with secret.
3. GET `/v1/otp/wait?key=…` returns OTP within timeout.
4. Admin login → PATCH credentials → re-login.
5. Flipkart suite: `sync-otp-keys` pulls FP- keys.

---

## 20. Future Enhancement Opportunities

- Signed JWT (replace `.unsigned` tokens)
- Redis-backed OTP store for PM2 cluster
- Rate limiting middleware on ingest
- Play Store internal track automation
- Per-user webhook secret rotation
- Prometheus `/metrics` endpoint

---

## 21. Dependencies

| Dependency | Purpose |
|------------|---------|
| express | HTTP server |
| bcryptjs | Password hashing |
| dotenv | Configuration |
| multer + xlsx | Excel user import |
| firebase-admin | Optional Firestore backend |

---

## 22. External Services

| Service | Usage |
|---------|-------|
| Flipkart Automation Suite | `OTP_PLATFORM_URL`, key sync |
| Firebase (optional) | Auth + Firestore |
| nginx on VPS | TLS termination → :5055 |
| GitHub | Source of truth (deploy via tar) |

---

## Related documents

- [OTP & SMS (Flipkart integration)](otp-sms.md)
- [Infrastructure Guide](../08-devops/INFRASTRUCTURE.md)
- [Deployment](../08-devops/DEPLOYMENT.md)
- [Android guide](../../../sms-otp-forwarder/docs/07-Android-Development-Guide.md) (legacy path)
