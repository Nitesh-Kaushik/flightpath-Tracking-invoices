# Current System Overview (Layman Guide)

**Who this is for:** team members, leads, and anyone who needs to understand *what we built*, *why*, *how pieces connect*, and *what not to break*.

**Source of truth in code:** `packages/database/prisma/schema.prisma`, `apps/api/src/app.ts`, `apps/desktop-agent/`, `team/README.txt`  
**Deeper technical docs:** `docs/knowledge-base/`, `docs/01_System_Architecture.md`, `docs/DESKTOP_CLIENT_EXE.md`, `docs/TEAM_UPDATE_FLOW.md`

---

## 1. What this project is (in plain English)

Think of the Flipkart Automation Suite as a **control room + robots**:

| Piece | Everyday meaning |
|-------|------------------|
| **Website / EXE** | The control room — operators click Login, Checkout, Tracking |
| **API + Database** | The filing cabinet — accounts, orders, balances, who owns what |
| **Playwright Chrome** | The robot that opens Flipkart in a real browser and clicks for you |
| **Desktop agent** | On production: the robot runs on **your PC**, not on the VPS (saves server RAM) |
| **OTP / SMS platform** | Helps read login OTPs when Flipkart asks for them |

**Admin** sees everyone’s data. **Member** sees only their own rows (`ownerId`).

Production site: https://flipkart.flightpath.co.in  
API: https://api.flipkart.flightpath.co.in

---

## 2. Current work structure (folders)

```
flipkart-automation-suite/
├── apps/
│   ├── web/              ← Next.js dashboard (what you see)
│   ├── api/              ← Express API + queues/worker
│   └── desktop-agent/    ← Claims jobs; runs Chrome on operator PC
├── packages/
│   ├── database/         ← Prisma + PostgreSQL models
│   └── automation/       ← Playwright bots (login, gift, checkout, tracking)
├── desktop-client/       ← Python EXE shell (same UI as website)
├── team/                 ← Windows bats (PULL-AND-RUN, EXE, deploy)
├── scripts/              ← VPS deploy helpers
└── docs/                 ← This guide + knowledge-base
```

### Why a monorepo (one repo, many packages)?

| Merit | Demerit |
|-------|---------|
| Shared types/DB between API and agent | Bigger repo to clone |
| One PR can update UI + bot together | Need `npm` workspaces discipline |
| Team owns clear folders | Wrong folder edits cause merge pain |

---

## 3. Design: how a click becomes Flipkart work

```mermaid
flowchart TB
  subgraph OperatorPC["Operator PC"]
    UI[Web UI or EXE]
    Agent[desktop-agent]
    Chrome[Playwright Chrome]
  end

  subgraph VPS["VPS server"]
    API[flipkart-api]
    Web[flipkart-web]
    PG[(PostgreSQL)]
    Redis[(Redis / BullMQ)]
  end

  UI -->|HTTPS JWT| API
  API --> PG
  API --> Redis
  UI -->|Login / Checkout click| API
  API -->|queue DesktopAutomationJob| PG
  Agent -->|claim job / heartbeat| API
  Agent --> Chrome
  Chrome -->|Flipkart.com| FK[Flipkart]
  Agent -->|persist status/balances| API
```

### Two operating modes (do not mix mentally)

| | **Local `PULL-AND-RUN`** | **EXE / production portal** |
|--|--------------------------|------------------------------|
| Data | Postgres on your PC | Postgres on VPS |
| UI | localhost:3000 | EXE or flipkart.flightpath.co.in |
| Chrome | On your PC via API (`LOGIN_EXECUTION=server`) | On your PC via **agent** (`LOGIN_EXECUTION=agent`) |
| Why | Easy coding/debug | VPS RAM cannot host hundreds of Chrome profiles |

**Why agent on VPS?** If 100 members each log in 16 accounts on the server, that is ~1600 Chromium profiles → server failure. So production **queues** work; Chrome stays local.

---

## 4. Dependencies — what we use and why

### Core stack

| Tech | Role | Merits | Demerits |
|------|------|--------|----------|
| **PostgreSQL** | Main database | Reliable, relational, good for ownership/RBAC | Needs backups; schema changes need care |
| **Prisma** | DB toolkit / schema | Clear models, type-safe queries | Lead must review `schema.prisma` changes |
| **Express** | REST API | Simple modules per feature | Not a full “enterprise bus”; we keep it modular |
| **Next.js + React** | Dashboard UI | Fast pages, familiar for web team | Build/deploy heavier than static HTML |
| **Playwright** | Browser automation | Real Flipkart UI; stealth plugins | Fragile if Flipkart changes DOM; CPU/RAM heavy |
| **BullMQ + Redis** | Background jobs (local/server queues) | Retries, concurrency | Extra service to run (Memurai/Redis) |
| **Socket.io** | Live UI updates | OTP/progress without refresh | Needs CORS/config |
| **JWT + bcrypt** | Login security | Stateless API auth | Tokens must be refreshed |
| **Zod** | Validate API input | Catches bad payloads early | Extra schemas to maintain |
| **Python + pywebview** | Desktop EXE shell | Same website inside a window | Needs Node agent beside it for Chrome jobs |

### Workspace packages

| Package | Used by | Why |
|---------|---------|-----|
| `@flipkart/database` | API, agent | One schema for everyone |
| `@flipkart/automation` | API (local server mode), agent | One bot codebase |

### Supporting libs (short)

- **xlsx / papaparse** — CSV/Excel import-export  
- **multer + pdf-parse** — invoice PDF upload/parse  
- **pino** — API request logs  
- **dotenv** — env config  

---

## 5. Database design (tables)

Database: **PostgreSQL**. Schema file: `packages/database/prisma/schema.prisma`.

### Big picture relationships

```mermaid
erDiagram
  User ||--o| MemberPermission : has
  User ||--o{ Account : owns
  User ||--o{ Card : owns
  User ||--o{ GiftCard : owns
  User ||--o{ OrderRun : owns
  User ||--o{ TrackingEntry : owns
  User ||--o{ InvoiceRecord : owns
  Tenant ||--o{ User : groups
  Account ||--o{ Coupon : has
  OrderRun ||--o{ OrderRunAccount : uses
  Account ||--o{ OrderRunAccount : linked
  OrderRun ||--o{ OtpSession : may_need
  Account ||--o{ TrackingSyncRun : syncs
  User ||--o{ DesktopAutomationJob : queues
```

### Table reference (layman + key columns)

#### People & access

| Table | What it stores | Important columns |
|-------|----------------|-------------------|
| **User** | Suite login (admin/member) | email, passwordHash, role, tenantId, isActive |
| **MemberPermission** | Which menu modules a member can open | flipkartAccounts, checkout, tracking, giftCards, … |
| **Tenant** | Optional company/org grouping | name, code, subscription dates |

#### Flipkart accounts & money tools

| Table | What it stores | Important columns |
|-------|----------------|-------------------|
| **Account** | Flipkart login row | email, mobile, otpKey, passwordEnc, accountType, status, storageState, superCoinBalance, walletBalance, ownerId |
| **Card** | Bank cards (encrypted) | bank, cardNoEnc, cvvEnc, ownerId |
| **GiftCard** | Gift cards (encrypted) | giftCardNoEnc, giftCardPasswordEnc, balance |
| **Coupon** | Coupon codes tied to an account | coupon, accountId |

#### Orders (checkout)

| Table | What it stores | Important columns |
|-------|----------------|-------------------|
| **OrderRun** | One checkout job | productUrl, qty, price, paymentOption, address*, status, flipkartOrderId, ownerId |
| **OrderRunAccount** | Which Flipkart accounts are used for that run | orderRunId, accountId, sortOrder |
| **OtpSession** | Waiting for OTP during login/checkout | accountEmail, status, otp, expiresAt |

#### Tracking & invoices

| Table | What it stores | Important columns |
|-------|----------------|-------------------|
| **TrackingEntry** | Order delivery / return / refund snapshot | flipkartOrderId, delivery fields, accountId, orderRunId |
| **TrackingSyncRun** | “See all updates” scrape job | accountId, period, status, ordersScraped |
| **InvoiceRecord** | Parsed invoice metadata | orderId, invoiceNo, amounts, pdfPath |

#### Ops / platform

| Table | What it stores | Important columns |
|-------|----------------|-------------------|
| **InventoryItem** | Stock bookkeeping | sku, productName, quantities, tenantId |
| **Notification** | In-app notices | type, title, message, isRead |
| **SystemSetting** | Key/value settings | key, value (JSON) |
| **AuditLog** | Who did what | action, entity, entityId |
| **ApkSession** | SMS APK device connected | deviceId, lastHeartbeat |
| **DesktopAutomationJob** | Queued Chrome work for agent | action, accountIds, status, error, resultJson |
| **DesktopAgentHeartbeat** | Is the member’s agent online? | userId, label, lastSeenAt |

### Important enums (status words)

- **AccountStatus:** Active, Failed, Blocked, Cooldown  
- **OrderRunStatus:** Pending → Queued → LoggingIn → … → Success / Failed / CaptchaBlocked / …  
- **DesktopJobStatus:** Queued, Claimed, Running, Done, Failed  
- **AccountType:** Gmail, Gmail Redirect, Domain Main, Rediff  
- **PaymentOption:** COD, Card, Gift Card  

### Design choices (merits / demerits)

| Choice | Merit | Demerit |
|--------|-------|---------|
| `ownerId` on business rows | Simple Member isolation | Must remember scope in every query |
| Encrypted card/gift/password fields | Safer at rest | Need `ENCRYPTION_KEY`; can’t “read” in DB UI easily |
| `storageState` JSON on Account | Reuse logged-in Flipkart session | Large JSON; session can expire |
| Desktop jobs table | Protects VPS from Chrome load | Agent must stay running or jobs wait |
| Denormalized `accountEmails` on OrderRun | Fast UI display | Can drift vs join table — treat join as source of truth for runs |

---

## 6. APIs we use (REST map)

Base (local): `http://127.0.0.1:4000`  
Base (prod): `https://api.flipkart.flightpath.co.in`  

Most routes need **Bearer JWT** from `/api/auth/login`. Permissions gate modules.

| Prefix | Purpose | Typical actions |
|--------|---------|-----------------|
| `GET /health` | Is API (+ Redis) alive? | Monitoring |
| `/api/auth` | Suite login | login, refresh, me, bootstrap |
| `/api/accounts` | Flipkart accounts | CRUD, import/export, **login**, balances, refresh-balances |
| `/api/gift-cards` | Gift cards | CRUD, import, **run-automation** |
| `/api/coupons` | Coupons | CRUD, import/export |
| `/api/cards` | Bank cards | CRUD, import/export |
| `/api/order-runs` | Checkout jobs | create, run, retry, OTP/bank-offer helpers |
| `/api/tracking` | Tracking | list/merged, scrape, sync, export |
| `/api/invoices` | Invoices | list, parse PDF |
| `/api/members` | Admin creates operators | CRUD + permissions |
| `/api/tenants` | Tenants | CRUD / renew |
| `/api/inventory` | Inventory | CRUD, import/export |
| `/api/settings` | Concurrency / APK status | get/patch |
| `/api/otp-sessions` | Manual/pending OTP | list, subscribe, manual submit |
| `/api/otp-platform` | Bridge to SMS OTP platform | status, users |
| `/api/webhook` | Incoming OTP / APK heartbeat | machine-to-machine |
| `/api/desktop` | EXE / agent protocol | bootstrap, sync, heartbeat, **jobs/claim**, **jobs/:id/complete**, persist-account |

### Desktop job actions (queued when `LOGIN_EXECUTION=agent`)

`LOGIN` · `REFRESH_BALANCES` · `ADD_GIFT_CARD` · `CHECKOUT` · `TRACKING_SCRAPE` · `TRACKING_SYNC`

### Success / failure visibility

| Place | What you see |
|-------|----------------|
| DB | `DesktopAutomationJob.status` + `error` + `resultJson` |
| Operator PC | `%APPDATA%\FlipkartSuite\logs\tasks-YYYY-MM-DD.jsonl` |
| VPS API logs | `[desktop-job] SUCCESS\|FAILURE …` |

Full generated inventory: `docs/knowledge-base/04-api/`.

---

## 7. Automation modules (robots)

| File (under `packages/automation/src/`) | Job |
|----------------------------------------|-----|
| `flipkart-account-login.ts` | Log into Flipkart accounts (OTP) |
| `flipkart-giftcard-add.ts` | Add gift cards |
| `account-balance-scraper.ts` | SuperCoin / wallet balances |
| `flipkart-checkout-bot.ts` | Place orders (Vishal) |
| `flipkart-tracking-sync.ts` | Sync My Orders / tracking (Vishal) |
| `automation-runner.ts` | Shared runner for LOGIN / gift / balances |
| `otp-session-manager.ts` / `instamail-otp-client.ts` | OTP helpers |

---

## 8. Team ownership (who updates what)

| Area | Owner | Rule |
|------|-------|------|
| Checkout / tracking sync bots | Vishal | Change only via their PR |
| Accounts login / gift / scrapers / most UI | Ritik | Change only via their PR |
| Invoice feature | Nitesh | Wait for real feature PRs (scaffold may already exist) |
| `schema.prisma` | Lead only | Never casual edits |
| VPS deploy / EXE agent path | Lead | After team PR merged + smoke build |

See `docs/TEAM_UPDATE_FLOW.md` — **do not rewrite remaining modules ahead of the team.**

---

## 9. How to run (quick)

| Goal | Command |
|------|---------|
| Local full stack | `team\PULL-AND-RUN.bat` |
| Production-like EXE + agent | `team\BUILD-EXE.bat` then `team\RUN-EXE.bat` |
| Agent only | `team\RUN-LOCAL-AGENT.bat` |
| Lead deploy | `team\UPLOAD-GIT-VPS.bat` or `scripts\deploy-to-vps.ps1` |

Local login default: `admin@flipkart-suite.local` / `Admin@12345`

---

## 10. Merits & demerits of the overall architecture

### Merits
- **Clear split:** UI/data on server, heavy Chrome on operator PCs  
- **RBAC:** Admin vs Member without separate databases  
- **Shared automation package:** API and agent use the same bots  
- **Queue + logs:** Failures are visible (DB + JSONL + API logs)  
- **Team bats:** Joiners can run without memorizing long npm commands  

### Demerits / risks
- Flipkart UI changes break selectors → bots need updates  
- Agent must be online or jobs sit Queued  
- EXE still needs Node + repo for agent today (not a fully offline robot)  
- Encrypted secrets need correct `ENCRYPTION_KEY` on every environment  
- Redis/BullMQ adds moving parts for local queues  

---

## 11. Where to read next

| Topic | Doc |
|-------|-----|
| EXE / agent detail | `docs/DESKTOP_CLIENT_EXE.md` |
| Daily team process | `docs/TEAM_DEV_PLAYBOOK.md` |
| Lead merge after team PRs | `docs/TEAM_UPDATE_FLOW.md` |
| DB dictionary | `docs/knowledge-base/03-database/DATABASE-DICTIONARY.md` |
| API reference | `docs/knowledge-base/04-api/API-REFERENCE.md` |
| System architecture (formal) | `docs/01_System_Architecture.md` |

---

*Last aligned with main after Vishal checkout/tracking merge, Nitesh invoice scaffold, desktop task logs, and `LOGIN_EXECUTION=agent` on VPS.*
