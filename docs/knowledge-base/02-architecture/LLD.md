# Low-Level Design (LLD)

## 1. API server bootstrap (`apps/api/src/index.ts`)

```mermaid
sequenceDiagram
    participant M as index.ts
    participant E as Express
    participant S as Socket.io
    participant W as worker.ts

    M->>E: cors, json, pinoHttp
    M->>E: mount routers
    M->>S: attach to httpServer
    alt --worker argv
        M->>W: startWorker()
    end
    M->>E: listen PORT
```

**Key functions:**
- Express app creation, CORS allowlist from `SOCKET_CORS_ORIGIN`
- `requireAuth` on protected mounts
- Dynamic worker import when `process.argv.includes('--worker')`

## 2. Authentication flow

### Login (`POST /api/auth/login`)

| Step | Function | File |
|------|----------|------|
| 1 | Parse `LoginSchema` | `routes/auth.ts` |
| 2 | `prisma.user.findUnique` by email | |
| 3 | `verifyPassword` OR `loginOtpPlatform` fallback | `lib/auth.ts`, `lib/otp-platform.ts` |
| 4 | `signAccessToken`, `signRefreshToken` | `lib/auth.ts` |
| 5 | Return user + tokens | |

**Token TTL:** 15m access (member), 12h (admin); refresh 7d/30d.

### Middleware (`middleware/auth.ts`)

- `requireAuth`: extracts Bearer token, verifies JWT, loads user + permissions → `req.user`
- `requirePermission(...keys)`: OR-check via `hasModulePermission`

## 3. RBAC implementation

```typescript
// ownerScope — list filter
SUPER_ADMIN | ADMIN → {}
MEMBER → { ownerId: user.sub }

// assertOwnsRecord — mutation guard
elevated → pass
member → row.ownerId must equal user.sub else 404
```

Files: `lib/rbac.ts`, `lib/ownership.ts`

## 4. Order run lifecycle

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> LoggingIn
    LoggingIn --> InCart
    InCart --> ApplyingOffers
    ApplyingOffers --> Payment
    Payment --> PlacingOrder
    PlacingOrder --> Success
    PlacingOrder --> Failed
    LoggingIn --> CaptchaBlocked
    LoggingIn --> ManualIntervention
    InCart --> ConstraintFailed
```

**Producer:** `routes/order-runs.ts` → `orderQueue.add('execute-order', { runId })`

**Consumer:** `worker.ts` → `FlipkartCheckoutBot.execute()`

**Status callbacks:** `onStatusChange` → prisma update + `broadcastOrderStatus`

## 5. OTP session state machine

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Received: webhook/manual
    Pending --> Expired: timeout 120s
    Pending --> Manual: manualOtp flag
    Received --> [*]
```

**Class:** `OtpSessionManager` (`packages/automation/src/otp-session-manager.ts`)

| Method | Params | Returns | Errors |
|--------|--------|---------|--------|
| `createSession` | `accountEmail`, `orderRunId?` | `sessionId` | DB errors |
| `waitForOtp` | `sessionId` | `Promise<string>` | Timeout → reject |
| `resolveOtp` | `OtpPayload` | void | Updates DB, emits event |
| `resolveManualOtp` | `sessionId`, `otp` | void | |

## 6. Encryption (`packages/automation/src/crypto.ts`)

| Function | Input | Output | Algorithm |
|----------|-------|--------|-----------|
| `encrypt` | plaintext, secret? | `iv:tag:ciphertext` hex | AES-256-GCM |
| `decrypt` | ciphertext, secret? | plaintext | |
| `encryptAccountPassword` | password | `enc:v1:...` | wraps encrypt |
| `decryptAccountPassword` | Account row | password string | prefers passwordEnc |

**Key:** `ENCRYPTION_KEY` (64 hex chars) or scrypt dev fallback.

## 7. FlipkartCheckoutBot (`flipkart-checkout-bot.ts`)

| Method | Purpose |
|--------|---------|
| `execute(ctx)` | Full pipeline orchestration |
| `login(ctx)` | OTP login, session restore |
| `addToCartAndValidate(ctx)` | Price/delivery constraints |
| `applyOffers(ctx)` | Coupon + SuperCoin toggles |
| `processPayment(ctx)` | COD / Card / GiftCard |
| `placeOrder(ctx)` | Scrape order ID |

**Dependencies:** Playwright, stealth plugin, `otpSessionManager`, Prisma for session persistence.

## 8. Web client (`apps/web`)

| File | Responsibility |
|------|----------------|
| `lib/api.ts` | `apiFetch`, token storage, `restoreSession`, `downloadExport` |
| `context/auth-context.tsx` | User state, permissions, login/logout, `updateCredentials` |
| `components/layout/sidebar.tsx` | Permission-filtered navigation |
| `components/crud/crud-table.tsx` | Reusable data tables |

**Next.js proxy:** `next.config.js` rewrites `/api/:path*` → `${API_URL}/api/:path*`

## 9. Database access pattern

- Singleton `prisma` in `packages/database/src/index.ts`
- All routes import `{ prisma } from '@flipkart/database'`
- Transactions: use `prisma.$transaction` where multi-row atomicity needed (extend as required)

## 10. Logging

- HTTP: `pino-http` access logs
- Worker: `console.log` / `console.error` on job failure
- Bot: status callbacks persist to DB (durable audit)

**Monitoring points:** `/health`, container logs, Socket.io connection count, BullMQ failed jobs.
