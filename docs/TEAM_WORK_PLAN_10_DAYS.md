# Flipkart Automation Suite — 10-Day Team Work Plan

**Project:** `flipkart-automation-suite`  
**Sprint duration:** 10 working days  
**Prepared for:** Vishal (Lead), Member 1, Member 2  
**Last updated:** June 20, 2026  
**Location:** `flipkart-automation-suite/docs/` (same folder on GitHub and local clone)

| File in this folder | Description |
|---------------------|-------------|
| `TEAM_WORK_PLAN_10_DAYS.md` | This document — detailed 10-day plan with Mermaid diagrams |

---

## 1. Team roster & roles

| Person | Role | Primary ownership | Reports to |
|--------|------|-------------------|------------|
| **Vishal** | Tech Lead / Integrator | Architecture, queues, OTP infra, code review, deployment | — |
| **Member 1** | Automation Engineer | Checkout bot, order engine UI, Flipkart RPA | Vishal |
| **Member 2** | Platform Engineer | Tracking, invoices, cards/gifts, Android APK | Vishal |

### Responsibility model (RACI)

| Area | Vishal | Member 1 | Member 2 |
|------|:------:|:--------:|:--------:|
| `schema.prisma` changes | **A** | C | C |
| Checkout / order runs | I | **R/A** | C |
| Tracking / invoices | I | C | **R/A** |
| OTP webhook + APK | **A** | C | **R** (APK) |
| BullMQ workers | **R/A** | C | C |
| Dashboard (web) | C | **R** (checkout pages) | **R** (mgmt/tracking pages) |
| Production deploy | **R/A** | I | I |

**R** = Responsible · **A** = Accountable · **C** = Consulted · **I** = Informed

---

## 2. System overview (what we are building)

```mermaid
flowchart TB
    subgraph Team["Team ownership zones"]
        direction TB
        V["Vishal — Integration layer"]
        M1["Member 1 — Order Engine"]
        M2["Member 2 — Post-Order & Mobile"]
    end

    subgraph Client
        WEB["Next.js Dashboard<br/>apps/web"]
        APK["SMS OTP APK<br/>android/sms-listener"]
    end

    subgraph Backend["API + Workers — apps/api"]
        REST["Express REST"]
        WS["Socket.io"]
        WH["OTP Webhooks"]
        Q["BullMQ Queues"]
    end

    subgraph Automation["packages/automation"]
        BOT["FlipkartCheckoutBot"]
        TRK["TrackingScraper"]
        INV["InvoiceParser"]
    end

    subgraph Data
        PG[("PostgreSQL")]
        RD[("Redis")]
    end

    WEB --> REST
    WEB <--> WS
    APK --> WH
    REST --> Q
    WH --> BOT
    Q --> BOT & TRK & INV
    BOT & TRK & INV --> PG
    Q --> RD

    V -.-> REST & Q & WH
    M1 -.-> BOT & WEB
    M2 -.-> TRK & INV & APK & WEB
```

---

## 3. Work segregation map

```mermaid
flowchart LR
    subgraph M1["Member 1 — Order Engine"]
        A1["flipkart-checkout-bot.ts"]
        A2["worker.ts order-runs"]
        A3["checkout page"]
        A4["processing page"]
        A5["accounts / coupons UI"]
    end

    subgraph M2["Member 2 — Platform"]
        B1["tracking-scraper.ts"]
        B2["invoice-parser + fetch"]
        B3["tracking / invoice pages"]
        B4["cards / gift-cards UI"]
        B5["Android SMS APK"]
    end

    subgraph V["Vishal — Integration"]
        C1["OTP cross-process fix"]
        C2["New BullMQ queues"]
        C3["schema + audit logs"]
        C4["PR review + E2E smoke"]
    end

    M1 -->|OrderRun records| M2
    M2 -->|Account / OTP config| M1
    V --> M1 & M2
```

### Folder ownership (avoid merge conflicts)

| Path | Owner | Do not edit without sync |
|------|-------|----------------------------|
| `packages/automation/src/flipkart-checkout-bot.ts` | Member 1 | Vishal (review only) |
| `packages/automation/src/tracking-scraper.ts` | Member 2 | — |
| `packages/automation/src/invoice-parser.ts` | Member 2 | Vishal (fetch job) |
| `apps/api/src/worker.ts` | Vishal | Member 1 (checkout logic) |
| `apps/api/src/queues/*` | Vishal | Both (consume queues) |
| `apps/api/src/routes/order-runs.ts` | Member 1 | Vishal |
| `apps/api/src/routes/tracking.ts` | Member 2 | — |
| `apps/api/src/routes/invoices.ts` | Member 2 | Vishal (Day 5) |
| `apps/web/src/app/workspace/checkout/*` | Member 1 | — |
| `apps/web/src/app/workspace/processing/*` | Member 1 | Vishal (Socket.io) |
| `apps/web/src/app/workspace/tracking/*` | Member 2 | — |
| `android/sms-listener/*` | Member 2 | Vishal (webhook contract) |
| `packages/database/prisma/schema.prisma` | **Vishal only** | Everyone proposes via PR |

---

## 4. 10-day timeline (Gantt view)

```mermaid
gantt
    title Flipkart Automation Suite — 10-Day Sprint
    dateFormat  YYYY-MM-DD
    axisFormat  Day %d

    section Vishal
    OTP architecture fix           :v1, 2026-06-23, 2d
    BullMQ queues + workers        :v2, after v1, 2d
    Invoice fetch API + audit log  :v3, after v2, 2d
    Processing Socket + E2E deploy :v4, after v3, 4d

    section Member 1
    Shipping address in bot        :m1a, 2026-06-23, 2d
    Selector hardening + payment   :m1b, after m1a, 3d
    Checkout UI + manual OTP       :m1c, after m1b, 3d
    Captcha resume + coupon UI     :m1d, after m1c, 2d

    section Member 2
    Tracking worker + sync UI      :m2a, 2026-06-23, 3d
    Supercoin scrape + gift UI     :m2b, after m2a, 3d
    Invoice export + Android harden :m2c, after m2b, 4d
```

---

## 5. Daily plan — Vishal (Lead)

> **Your job:** keep both tracks unblocked, own shared infra, approve schema/API contracts, merge to `main`.

### Day 1 — OTP architecture (critical path)

**Goal:** OTP from Android webhook must reach Playwright even when API and worker run in separate processes.

| Task | Files | What to do |
|------|-------|------------|
| Diagnose current OTP flow | `packages/automation/src/otp-session-manager.ts`, `apps/api/src/routes/webhook.ts`, `apps/api/src/worker.ts` | Document: in-memory `EventEmitter` only works in same Node process |
| Implement Redis pub/sub bridge | `otp-session-manager.ts`, `apps/api/src/lib/redis.ts` | Publish OTP to Redis channel `otp:{sessionId}`; worker subscribes |
| Test end-to-end | Postman + mock OTP | Worker waits → webhook POST → bot resumes |

**Acceptance criteria:**
- [ ] OTP injected when API and worker are **separate terminals**
- [ ] Timeout after 120s still marks run `FAILED` cleanly
- [ ] Rate limit on webhook unchanged

**Hours:** ~6–8h

---

### Day 2 — OTP polish + integration contract

| Task | Files | What to do |
|------|-------|------------|
| Manual OTP path review | `apps/api/src/routes/order-runs.ts` | Ensure `POST /order-runs/:id/otp/manual` uses same Redis bridge |
| Document OTP contract | `docs/OTP_CONTRACT.md` (new) | Payload shapes for Member 1 UI + Member 2 APK |
| Code review Member 1 Day 1 PR | — | Shipping address bot changes |

**Acceptance criteria:**
- [ ] Shared OTP contract doc approved by both members
- [ ] Both manual and APK paths use Redis

**Hours:** ~6h

---

### Day 3 — BullMQ queue infrastructure

**Goal:** Add the three missing queues from `ARCHITECTURE.md`.

| Queue name | Purpose | Consumer |
|------------|---------|----------|
| `supercoin-refresh` | Scrape SuperCoin balance per account | Member 2 automation |
| `tracking-sync` | Scrape order tracking from Flipkart | Member 2 automation |
| `invoice-fetch` | Download invoice PDFs headlessly | Member 2 + you (API route) |

| Task | Files | What to do |
|------|-------|------------|
| Create queue modules | `apps/api/src/queues/supercoin-queue.ts`, `tracking-queue.ts`, `invoice-queue.ts` | Mirror `order-queue.ts` pattern |
| Register workers | `apps/api/src/worker.ts` | Import and start all workers behind `--worker` flag |
| Stub handlers | Same files | Log job received; Member 2 fills logic Days 4–6 |

**Acceptance criteria:**
- [ ] Jobs can be enqueued via API (even if handler is placeholder)
- [ ] Redis keys visible in BullMQ / logs

**Hours:** ~7h

---

### Day 4 — Wire supercoin stub + worker improvements

| Task | Files | What to do |
|------|-------|------------|
| Replace coupons stub | `apps/api/src/routes/coupons.ts` line ~97 | `POST /refresh-supercoins` → enqueue `supercoin-refresh` job |
| Multi-account in order worker | `apps/api/src/worker.ts` | Loop `run.accounts` by `sortOrder`, not just `[0]` |
| Concurrency hot-reload | `apps/api/src/worker.ts`, `settings.ts` | Re-read concurrency limit every N jobs or via Redis pub/sub |

**Acceptance criteria:**
- [ ] Supercoin button on coupons page queues real job (Member 2 implements scrape Day 5)
- [ ] Order run uses all linked accounts when configured

**Hours:** ~6–7h

---

### Day 5 — Invoice fetch API + audit logging

| Task | Files | What to do |
|------|-------|------------|
| `POST /api/invoices/fetch` | `apps/api/src/routes/invoices.ts` | Accept order IDs → enqueue `invoice-fetch` |
| Audit log middleware | New `apps/api/src/middleware/audit.ts` | Log reads of `Card` and `GiftCard` to `AuditLog` table |
| Schema check | `packages/database/prisma/schema.prisma` | Add indexes if needed (Vishal merges) |

**Acceptance criteria:**
- [ ] Invoice fetch returns `{ jobId, status: "queued" }`
- [ ] Card GET writes audit row with userId + timestamp

**Hours:** ~7h

---

### Day 6 — Processing page live updates (support Member 1)

| Task | Files | What to do |
|------|-------|------------|
| Socket.io on processing page | `apps/web/src/app/workspace/processing/page.tsx`, `apps/api/src/socket.ts` | Subscribe to `order-status` events; auto-refresh table |
| Retry button API verify | `order-runs.ts` | Confirm `POST /order-runs/:id/retry` re-queues correctly |
| Pair with Member 1 | — | Review manual OTP modal PR |

**Acceptance criteria:**
- [ ] Processing page updates without manual refresh when run status changes
- [ ] Retry works from UI

**Hours:** ~6h

---

### Day 7 — Code review + integration testing

| Task | What to do |
|------|------------|
| Review all open PRs | Member 1 bot + Member 2 tracking |
| Integration test | Seed DB → create order run → mock OTP → verify status flow |
| Fix cross-team bugs | OTP session IDs, enum mismatches |

**Acceptance criteria:**
- [ ] One full checkout run succeeds in dev environment
- [ ] Tracking sync job runs without crashing worker

**Hours:** ~8h

---

### Day 8 — E2E smoke script + env validation

| Task | Files | What to do |
|------|-------|------------|
| Smoke script | `scripts/smoke-e2e.sh` or `.ps1` | Health → login → list accounts → create run |
| Env validation | `apps/api/src/index.ts` startup | Fail fast if `DATABASE_URL`, `REDIS_URL`, `ENCRYPTION_KEY` missing |
| README update | `README.md` | Document multi-worker setup |

**Acceptance criteria:**
- [ ] New developer can run smoke script and see green checks
- [ ] Missing env shows clear error message

**Hours:** ~6h

---

### Day 9 — Security pass + RBAC verification

| Task | What to do |
|------|------------|
| Verify RBAC on all routes | Members page permissions match API middleware |
| Encrypt account passwords at rest | Align with card encryption pattern |
| Review APK webhook secret | Match `OTP_WEBHOOK_SECRET` |

**Acceptance criteria:**
- [ ] Member role cannot access `/api/cards` without permission
- [ ] No plaintext card CVV in logs

**Hours:** ~6h

---

### Day 10 — Sprint close + deploy prep

| Task | What to do |
|------|------------|
| Sprint demo | Each member demos their module (15 min each) |
| Merge `main` | All PRs merged, tag `v0.2.0-sprint1` |
| Deploy checklist | Worker VPS: `npx playwright install-deps`, Redis, PG |
| Retrospective | 30-min: what blocked, what to defer to Sprint 2 |

**Deliverables:**
- [ ] Deploy doc in `docs/DEPLOYMENT.md`
- [ ] Known issues list in `docs/KNOWN_ISSUES.md`

**Hours:** ~6h

---

## 6. Daily plan — Member 1 (Order Engine / Automation)

> **Your job:** make checkout automation reliable end-to-end — bot, checkout form, live processing UI.

### Day 1 — Shipping address in checkout bot

**Problem:** `OrderRun` stores address fields but `FlipkartCheckoutBot` never fills them.

| Task | File | Detail |
|------|------|--------|
| Read address from run config | `flipkart-checkout-bot.ts` | Accept `pinCode`, `locality`, `fullAddress`, `landmark` |
| Navigate to address step | Same | After cart, before payment — detect "Change" / "Add address" |
| Fill and save address | Same | Pincode → locality dropdown → street → continue |

**Acceptance criteria:**
- [ ] Bot reaches payment page with correct pincode applied
- [ ] Logs show `last_step: address_filled`

**Hours:** ~7h · **PR due:** EOD Day 1

---

### Day 2 — Address edge cases + login hardening

| Task | Detail |
|------|--------|
| Multiple saved addresses | Pick default or match pincode |
| Login selectors | Update XPath for current Flipkart login DOM |
| OTP wait logging | Clear console + DB `last_step` on each phase |

**Acceptance criteria:**
- [ ] Works for account with 0, 1, and 2+ saved addresses
- [ ] Login succeeds on live Flipkart (test account)

**Hours:** ~7h

---

### Day 3 — Cart, constraints & coupon application

| Task | File | Detail |
|------|------|--------|
| Add to cart flow | `flipkart-checkout-bot.ts` | Product URL → variant (color/size) → quantity |
| Price constraint | Same | Abort if `cartTotal > run.totalPrice` → status `CONSTRAINT_FAILED` |
| Delivery constraint | Same | Abort if ETA > `run.latestDeliveryDate` |
| Apply coupon | Same | Enter code from linked `Coupon` record |

**Acceptance criteria:**
- [ ] Constraint failure sets correct status and notification
- [ ] Valid coupon reduces cart total before payment

**Hours:** ~8h

---

### Day 4 — Payment flows (COD / Card / Gift card)

| Task | Detail |
|------|--------|
| COD selection | Click COD, skip card fields |
| Card payment | Decrypt card via `@flipkart/automation` crypto; fill PAN, expiry, CVV |
| Gift card payment | Apply gift card number + PIN |
| Place order | Confirm order ID captured → `SUCCESS` |

**Acceptance criteria:**
- [ ] All three payment modes tested once each (staging/test accounts)
- [ ] Order ID written to `OrderRun.flipkartOrderId`

**Hours:** ~8h

---

### Day 5 — Selector maintenance doc + captcha detection

| Task | Detail |
|------|--------|
| Live site pass | Run bot against 3 different products |
| Captcha pause | On reCAPTCHA detected → `CAPTCHA_BLOCKED`, notify dashboard |
| Selector doc | `docs/FLIPKART_SELECTORS.md` | List all selectors with fallback order |

**Acceptance criteria:**
- [ ] Captcha stops run without crash; user can resume later (Day 8)
- [ ] Selector doc checked in

**Hours:** ~7h

---

### Day 6 — Checkout UI: card & gift card pickers

| Task | File | Detail |
|------|------|--------|
| Fetch cards list | `apps/web/src/app/workspace/checkout/page.tsx` | `GET /api/cards` when payment = Card |
| Fetch gift cards | Same | `GET /api/gift-cards` when payment = GiftCard |
| Dropdown UI | Same | Bind `cardId` / `giftCardId` already in form state |
| Validation | Same | Require selection before submit |

**Acceptance criteria:**
- [ ] Checkout form sends correct `cardId` or `giftCardId` in POST body
- [ ] Empty lists show helpful message

**Hours:** ~6h

---

### Day 7 — Manual OTP modal on Processing page

| Task | File | Detail |
|------|------|--------|
| Detect `LOGGING_IN` + manual account | `processing/page.tsx` | Show OTP input when `account.manualOtp === true` |
| Submit OTP | Same | `POST /api/order-runs/:id/otp/manual` |
| Status feedback | Same | Show success/error toast |

**Flow diagram:**

```mermaid
sequenceDiagram
    participant U as Operator
    participant UI as Processing Page
    participant API as Express API
    participant Bot as FlipkartCheckoutBot

    Bot->>API: Status LOGGING_IN, waiting OTP
    API->>UI: Socket.io status update
    UI->>U: Show OTP input (manual_otp=true)
    U->>UI: Enter 6-digit OTP
    UI->>API: POST /order-runs/:id/otp/manual
    API->>Bot: Redis OTP delivered
    Bot->>Bot: Continue login → cart
```

**Acceptance criteria:**
- [ ] Manual OTP completes login without APK
- [ ] Wrong OTP shows error, allows retry

**Hours:** ~6h

---

### Day 8 — Captcha resume + retry UX

| Task | Detail |
|------|--------|
| Resume button | Processing page when status = `CAPTCHA_BLOCKED` |
| API route | `POST /order-runs/:id/resume` (coordinate with Vishal) |
| Retry button | Wire existing retry API in UI |
| Error detail column | Show `lastError` from run record |

**Acceptance criteria:**
- [ ] Operator can resume after solving captcha manually in browser
- [ ] Retry re-queues failed run

**Hours:** ~7h

---

### Day 9 — Coupon create UI + account picker

| Task | File | Detail |
|------|------|--------|
| Create coupon modal | `workspace/coupons/page.tsx` | Fields: code, account email, active flag |
| Account dropdown | Same | `GET /api/accounts` |
| Supercoin button | Same | Calls Vishal's real queue endpoint (Day 4) |

**Acceptance criteria:**
- [ ] New coupon appears in table after create
- [ ] Supercoin refresh shows "Queued" toast

**Hours:** ~6h

---

### Day 10 — Regression testing + bug fixes

| Task | Detail |
|------|--------|
| Full checkout regression | 5 test runs across payment types |
| Fix open bugs | From Vishal's Day 7 integration test |
| Demo prep | 15-min walkthrough: checkout → processing → success |

**Acceptance criteria:**
- [ ] ≥80% test runs succeed (allow Flipkart flakiness)
- [ ] Demo script written in PR description

**Hours:** ~7h

---

## 7. Daily plan — Member 2 (Platform / Tracking / Invoices / Android)

> **Your job:** everything after checkout — tracking, invoices, sensitive data UI, SMS APK reliability.

### Day 1 — Wire tracking scraper to API

**Problem:** `tracking-scraper.ts` exists but is never called.

| Task | File | Detail |
|------|------|--------|
| Import scraper in worker | New handler in `tracking-queue.ts` (Vishal creates queue Day 3 — prepare handler file) | `FlipkartTrackingScraper.scrape(orderId)` |
| API trigger | `apps/api/src/routes/tracking.ts` | `POST /api/tracking/sync` → enqueue job |
| Persist results | Same + Prisma | Upsert `TrackingEntry` rows |

**Acceptance criteria:**
- [ ] Manual API call queues sync job
- [ ] Tracking data saved to DB

**Hours:** ~7h · **Note:** Queue infra lands Day 3 — build handler locally, integrate Day 3

---

### Day 2 — Tracking UI: sync + error display

| Task | File | Detail |
|------|------|--------|
| "Sync now" button | `workspace/tracking/page.tsx` | Calls `POST /api/tracking/sync` |
| Merged view polish | Same | `/api/tracking/merged` — show internal + external orders |
| Fast track tab | Same | Fix: use dedicated endpoint for manual order ID add |
| Error column | Same | Show scrape failures |

**Acceptance criteria:**
- [ ] Sync button shows loading → success/error
- [ ] Merged tab shows data from both sources

**Hours:** ~7h

---

### Day 3 — Integrate tracking worker (with Vishal's queues)

| Task | Detail |
|------|--------|
| Connect handler to `tracking-sync` queue | Test with Vishal |
| Batch sync | Sync all orders from last 7 days |
| Socket notification | Broadcast when sync completes |

**Acceptance criteria:**
- [ ] Background sync runs without blocking API
- [ ] Dashboard notification on completion

**Hours:** ~6h

---

### Day 4 — SuperCoin balance scraper

| Task | File | Detail |
|------|------|--------|
| New module | `packages/automation/src/supercoin-scraper.ts` | Login → SuperCoin page → parse balance |
| Worker handler | `supercoin-queue.ts` | Update `Account.superCoinBalance` |
| Export from package | `packages/automation/src/index.ts` | Re-export scraper |

**Acceptance criteria:**
- [ ] Balance updated in DB after job
- [ ] Coupons page supercoin refresh shows new balance

**Hours:** ~8h

---

### Day 5 — Gift card create UI

| Task | File | Detail |
|------|------|--------|
| Create modal | `management/gift-cards/page.tsx` | Number, PIN, balance fields |
| Encryption | Uses API (already encrypts on POST) | Never log plaintext PIN |
| List refresh | Same | After create, reload table |

**Acceptance criteria:**
- [ ] Gift card created and usable in checkout (Member 1 Day 6 picker)
- [ ] PIN not visible in network tab response

**Hours:** ~5h

---

### Day 6 — Invoice fetch automation

| Task | Detail |
|------|--------|
| Headless PDF download | New `packages/automation/src/invoice-fetcher.ts` | Navigate order → download invoice PDF |
| Worker handler | `invoice-queue.ts` | Store path in `InvoiceRecord.pdfPath` |
| Coordinate with Vishal | `POST /api/invoices/fetch` (Day 5) | Test enqueue → download |

**Acceptance criteria:**
- [ ] PDF saved to local/S3 path in DB
- [ ] Parse endpoint can read downloaded PDF

**Hours:** ~8h

---

### Day 7 — Invoice Orders: export + management polish

| Task | File | Detail |
|------|------|--------|
| "Download Selected" | `workspace/invoice-orders/page.tsx` | Export selected rows to Excel |
| Bulk parse | Same | Multi-file upload progress |
| Management invoices page | `management/invoices/page.tsx` | Align columns with workspace page |

**Acceptance criteria:**
- [ ] Excel download works with ≥1 selected row
- [ ] Parsed fields match `invoice-parser.ts` output columns

**Hours:** ~7h

---

### Day 8 — Android: foreground service

**Problem:** SMS listener stops when app is killed.

| Task | File | Detail |
|------|------|--------|
| Foreground service | New `SmsListenerService.kt` | Persistent notification while listening |
| Start/stop from UI | `MainActivity.kt` | Bind to service |
| Manifest | `AndroidManifest.xml` | `FOREGROUND_SERVICE`, `POST_NOTIFICATIONS` |

**Architecture:**

```mermaid
flowchart TB
    SMS["SMS Received"] --> RCV["SmsOtpReceiver"]
    RCV --> SVC["SmsListenerService"]
    SVC --> API["POST /api/webhook/otp"]
    MAIN["MainActivity"] -->|start/stop| SVC
    SVC --> POLL["Poll /otp-sessions/pending every 5s"]
    SVC --> HB["Heartbeat every 30s"]
```

**Acceptance criteria:**
- [ ] Listener survives app swipe-away (foreground service active)
- [ ] OTP still delivered to webhook

**Hours:** ~8h

---

### Day 9 — Android: network security + background polling

| Task | File | Detail |
|------|------|--------|
| Cleartext HTTP for LAN dev | `res/xml/network_security_config.xml` | Allow user-configured API IP |
| WorkManager heartbeat | New `HeartbeatWorker.kt` | 30s heartbeat even if UI closed |
| Use stored JWT | `OtpApiClient.kt` | Send `Authorization` header on poll (optional) |

**Acceptance criteria:**
- [ ] APK connects to `http://192.168.x.x:4000` on physical device
- [ ] Heartbeat visible on SMS APK dashboard page

**Hours:** ~7h

---

### Day 10 — End-to-end post-order demo + bug fixes

| Task | Detail |
|------|--------|
| E2E flow | Order completes (Member 1) → tracking sync → invoice fetch → Excel export |
| Android soak test | 2-hour listener test with simulated SMS |
| Demo prep | 15-min walkthrough for Vishal |

**Acceptance criteria:**
- [ ] Full post-order pipeline demo ready
- [ ] Known Android limitations documented

**Hours:** ~7h

---

## 8. Cross-team dependencies

```mermaid
flowchart TD
    D1V["Day 1–2: Vishal OTP fix"] --> D7M1["Day 7: Member 1 manual OTP UI"]
    D3V["Day 3: Vishal queues"] --> D3M2["Day 3: Member 2 tracking worker"]
    D4V["Day 4: Vishal supercoin queue"] --> D4M2["Day 4: Member 2 supercoin scrape"]
    D5V["Day 5: Vishal invoice fetch API"] --> D6M2["Day 6: Member 2 invoice fetcher"]
    D5M1["Day 5: Member 1 gift/card payment"] --> D6M1["Day 6: Member 1 checkout pickers"]
    D5M2["Day 5: Member 2 gift card UI"] --> D6M1
    D2V["Day 2: OTP contract doc"] --> D9M2["Day 9: Member 2 Android JWT"]
```

| If this is late… | Blocked work | Mit workaround |
|------------------|--------------|----------------|
| Vishal OTP fix (Day 2) | Member 1 manual OTP | Run API+worker same process temporarily |
| Vishal queues (Day 3) | Member 2 tracking/supercoin | Direct function call in API route temporarily |
| Member 1 payment (Day 4) | Checkout picker testing | Use hardcoded cardId in API |
| Member 2 gift cards (Day 5) | Member 1 gift payment test | Seed gift card via Prisma seed |

---

## 9. Git & PR workflow

### Branch naming

```
feature/m1-shipping-address
feature/m1-manual-otp-ui
feature/m2-tracking-sync
feature/vishal-redis-otp-bridge
fix/m2-apk-foreground-service
```

### Rules

1. **No direct push to `main`** — Vishal merges all PRs
2. **One reviewer required** — cross-review (Member 1 reviews Member 2, vice versa)
3. **Schema changes** — Vishal must approve
4. **PR size** — target < 400 lines; split if larger
5. **PR template** — include: What / How to test / Screenshots

### Daily standup (15 min, 10:00 AM)

Each person answers:
1. What I finished yesterday
2. What I'm doing today
3. What is blocking me

Vishal keeps a running blocker list in Slack/Teams.

---

## 10. Definition of done (every task)

A task is **done** only when ALL of the following are true:

- [ ] Code merged to feature branch (or `main` by Day 10)
- [ ] Happy path tested locally
- [ ] At least one error case handled (not just success)
- [ ] No secrets in code or logs
- [ ] PR description explains how to test
- [ ] Vishal reviewed (or delegated reviewer approved)

---

## 11. Dashboard module access (RBAC)

Create member accounts in **Management → Members**:

| Module permission | Vishal | Member 1 | Member 2 |
|-------------------|:------:|:--------:|:--------:|
| dashboard | ✅ | ✅ | ✅ |
| flipkartAccounts | ✅ | ✅ | ❌ |
| couponsSuperCoins | ✅ | ✅ | ❌ |
| checkout | ✅ | ✅ | ❌ |
| processingOrders | ✅ | ✅ | ❌ |
| tracking | ✅ | ❌ | ✅ |
| invoiceOrders | ✅ | ❌ | ✅ |
| cards | ✅ | ❌ | ✅ |
| giftCards | ✅ | ❌ | ✅ |
| invoices | ✅ | ❌ | ✅ |
| smsApk | ✅ | ❌ | ✅ |
| members | ✅ | ❌ | ❌ |

Member 1 focuses on **Workspace → Checkout flow**.  
Member 2 focuses on **Management + Tracking + APK**.

---

## 12. Sprint success metrics (Day 10)

| Metric | Target | Owner |
|--------|--------|-------|
| Checkout run success rate (dev) | ≥ 80% | Member 1 |
| OTP delivery (APK + manual) | 100% in dev | Vishal + Members |
| Tracking sync for completed orders | Works | Member 2 |
| Invoice PDF → Excel | Works | Member 2 |
| Android listener uptime (2h test) | ≥ 95% | Member 2 |
| Open P0 bugs | 0 | Vishal |

---

## 13. Quick reference — key files

```
flipkart-automation-suite/
├── docs/
│   └── TEAM_WORK_PLAN_10_DAYS.md    ← this document
├── apps/
│   ├── api/src/
│   │   ├── worker.ts                 ← Vishal
│   │   ├── routes/                   ← split by owner above
│   │   └── queues/                   ← Vishal creates, Members consume
│   └── web/src/app/
│       ├── workspace/checkout/       ← Member 1
│       ├── workspace/processing/     ← Member 1 + Vishal
│       ├── workspace/tracking/       ← Member 2
│       └── management/               ← Member 2
├── packages/
│   ├── automation/src/
│   │   ├── flipkart-checkout-bot.ts  ← Member 1
│   │   ├── tracking-scraper.ts       ← Member 2
│   │   └── invoice-parser.ts         ← Member 2
│   └── database/prisma/schema.prisma ← Vishal only
└── android/sms-listener/             ← Member 2
```

---

## 14. Contact & escalation

| Situation | Action |
|-----------|--------|
| Blocked > 2 hours | Message Vishal immediately |
| Flipkart DOM changed | Member 1 updates selectors; notify team |
| Schema change needed | Propose in PR; Vishal reviews same day |
| APK device issue | Member 2 posts screenshot + device Android version |

---

*Document owner: Vishal · Review with team on Day 1 standup*
