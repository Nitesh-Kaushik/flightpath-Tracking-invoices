# Dependency Graph & Git Fork Workflow

**Repo:** [flipkart-automation-suite](https://github.com/FlightPath-Infogain/flipkart-automation-suite)  
**Related:** [TEAM_WORKFLOW.md](./TEAM_WORKFLOW.md) · [SOLUTION-ARCHITECTURE.md](./knowledge-base/02-architecture/SOLUTION-ARCHITECTURE.md)

---

## 1. npm workspace dependency graph

Build order (from root `package.json`): **database → automation → api → web**

```mermaid
flowchart TB
    subgraph Root["flipkart-automation-suite (root)"]
        LOCK["package-lock.json"]
    end

    subgraph Packages["packages/"]
        DB["@flipkart/database<br/>Prisma schema + client"]
        AUTO["@flipkart/automation<br/>Playwright bots & parsers"]
    end

    subgraph Apps["apps/"]
        API["@flipkart/api<br/>Express + BullMQ worker"]
        WEB["@flipkart/web<br/>Next.js dashboard"]
    end

    LOCK --> DB
    LOCK --> AUTO
    LOCK --> API
    LOCK --> WEB

    DB --> AUTO
    DB --> API
    AUTO --> API
    API -. "HTTP /api proxy" .-> WEB

    style DB fill:#1e3a5f,color:#fff
    style AUTO fill:#3d2a5f,color:#fff
    style API fill:#1e4d3a,color:#fff
    style WEB fill:#4d3a1e,color:#fff
```

### Package → package edges

| From | Depends on | Why |
|------|------------|-----|
| `@flipkart/database` | — | Leaf package; Prisma only |
| `@flipkart/automation` | `@flipkart/database` | Account types, `prisma` in scrapers |
| `@flipkart/api` | `@flipkart/database`, `@flipkart/automation` | Routes + workers call DB and bots |
| `@flipkart/web` | *(none workspace)* | Calls API over HTTP at runtime |

### Key npm libraries by package

| Package | Notable deps |
|---------|----------------|
| database | `@prisma/client`, `prisma` |
| automation | `playwright`, `playwright-extra`, `pdf-parse` |
| api | `express`, `bullmq`, `ioredis`, `socket.io`, `zod`, `bcryptjs` |
| web | `next`, `react`, `socket.io-client`, `papaparse`, `xlsx` |

---

## 2. Runtime / infrastructure dependency graph

What must be running for local dev or production:

```mermaid
flowchart LR
    subgraph DevMachine["Developer machine"]
        WEB2["web :3000"]
        API2["api :4000"]
        WORKER["BullMQ worker<br/>(--worker flag)"]
    end

    subgraph Docker["Docker Compose"]
        PG[("PostgreSQL 17")]
        RD[("Redis 7")]
    end

    subgraph External["Optional external"]
        OTP["OTP Platform<br/>sms-otp-forwarder :5055"]
        FK["Flipkart.com<br/>Playwright"]
        CHROME["Chrome / Chromium"]
    end

    WEB2 -->|REST + Socket| API2
    API2 --> PG
    API2 --> RD
    WORKER --> RD
    WORKER --> PG
    WORKER --> AUTO2["@flipkart/automation"]
    AUTO2 --> FK
    AUTO2 --> CHROME
    API2 -.->|sync-otp-keys| OTP
    APK["SMS APK"] -.->|webhook| API2
```

| Service | Required for | Env var |
|---------|--------------|---------|
| PostgreSQL | All data | `DATABASE_URL` |
| Redis | Checkout queue, SuperCoin jobs | `REDIS_URL` |
| API + worker | Automation jobs | `npm run dev -w @flipkart/api -- --worker` |
| Chrome | Playwright (Vishal checkout, Ritik scrapers) | `CHROME_EXECUTABLE_PATH` optional |
| OTP platform | Sync OTP keys, live OTP | `OTP_PLATFORM_URL` |

---

## 3. Module ownership overlay (team)

Who touches which node in the graph:

```mermaid
flowchart TB
    LEAD["@virrdhiman — Lead<br/>schema, merge, deploy"]
    VISHAL["@Vishal-scripts — Checkout"]
    RITIK["@Ritik0088 — Platform + scrapers"]

    LEAD --> DB2["packages/database"]
    VISHAL --> BOT["flipkart-checkout-bot.ts<br/>otp-session-manager.ts<br/>crypto.ts"]
    VISHAL --> ORD["order-runs worker"]
    RITIK --> SCR["supercoin / tracking / invoice scrapers"]
    RITIK --> ROUTES["apps/api/src/routes/*"]
    RITIK --> UI["apps/web/*"]

    BOT --> AUTO3["packages/automation"]
    SCR --> AUTO3
    ORD --> API3["apps/api/worker.ts"]
    SCR --> API3
    ROUTES --> API3
    UI --> WEB3["apps/web"]
    API3 --> DB2
```

| Area | Owner | Current issue |
|------|-------|---------------|
| Prisma schema | Lead | — |
| Checkout bot | Vishal | [#3](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/3) |
| Accounts tab | Ritik | [#4](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/4) |
| SuperCoin / tracking scrapers | Ritik | [#1](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/1), [#2](https://github.com/FlightPath-Infogain/flipkart-automation-suite/issues/2) |

---

## 4. Git fork workflow (feature branches)

We use **one shared repo** — not separate GitHub forks. Each developer **forks from `main` locally** with a feature branch, then merges back via PR.

```mermaid
gitGraph
    commit id: "main-stable"
    branch feature/accounts-tab-crud
    checkout feature/accounts-tab-crud
    commit id: "Ritik: accounts edit"
    commit id: "Ritik: import UX"
    checkout main
    merge feature/accounts-tab-crud id: "PR #4 merged" tag: "virrdhiman"
    branch fix/checkout-session-restore
    checkout fix/checkout-session-restore
    commit id: "Vishal: storageState"
    checkout main
    merge fix/checkout-session-restore id: "PR #3 merged" tag: "virrdhiman"
    commit id: "deploy VPS" type: HIGHLIGHT
```

### Branch naming

| Prefix | Use | Example |
|--------|-----|---------|
| `feature/` | New capability | `feature/accounts-tab-crud` |
| `fix/` | Bug / reliability | `fix/checkout-session-restore` |
| `docs/` | KB / docs only | `docs/dependency-graph` |


### Fork lifecycle (each developer)

```text
1. git checkout main && git pull origin main
2. git checkout -b feature/your-task        ← local "fork" from main
3. edit → npm run build → git push -u origin feature/your-task
4. Open PR → base: main → reviewer: @virrdhiman
5. CI green → lead merges
6. git checkout main && git pull origin main  ← everyone syncs
7. Lead: deploy-to-vps.ps1 when releasing
```

### Dependency rules when branching

| If you change… | Also do… | Who merges schema |
|----------------|----------|-------------------|
| `schema.prisma` | `npm run db:push`, update KB | **Lead only** |
| `packages/automation` | `npm run build` (api rebuilds) | Owner PR |
| `apps/api/routes` | Coordinate with automation if new fields | Ritik PR |
| `package.json` / lockfile | `npm ci` note in PR | Whoever changed deps |

### Sync when `main` moves ahead

```bash
git checkout feature/your-branch
git fetch origin
git merge origin/main
# resolve conflicts → npm run build → git push
```

---

## 5. CI & deploy dependency chain

```mermaid
flowchart LR
    PR["Pull Request"] --> CI["GitHub Actions CI"]
    CI --> B1["npm ci"]
    B1 --> B2["prisma validate"]
    B2 --> B3["npm run build"]
    B3 --> B4["npm run docs:update"]
    B4 --> MERGE["Lead merges to main"]
    MERGE --> DEPLOY["deploy-to-vps.ps1"]
    DEPLOY --> PROD["flipkart.flightpath.co.in"]
```

---

## 6. Quick reference

| Question | Answer |
|----------|--------|
| What depends on what? | database ← automation ← api; web → api (HTTP) |
| Build order? | `database` → `automation` → `api` → `web` |
| Git “fork”? | Feature branch from `main`, PR back to `main` |
| Who merges? | @virrdhiman |
| Shared deps file? | Root `package-lock.json` — always `npm ci` |
