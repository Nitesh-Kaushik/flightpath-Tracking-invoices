# Solution Architecture

## 1. System context

```mermaid
C4Context
    title Commerce Automation Platform — System Context
    Person(operator, "Operator", "Admin or Member")
    Person(devops, "DevOps", "Deploys and monitors")
    System(platform, "Flipkart Suite", "Monorepo platform")
    System_Ext(flipkart, "Flipkart.com", "E-commerce site")
    System_Ext(otp, "OTP Platform", "sms-otp-forwarder")
    System_Ext(apk, "SMS APK", "Android OTP forwarder")

    Rel(operator, platform, "HTTPS")
    Rel(devops, platform, "SSH / Docker")
    Rel(platform, flipkart, "Playwright HTTPS")
    Rel(platform, otp, "REST")
    Rel(apk, platform, "Webhook OTP")
```

## 2. Container diagram

```mermaid
C4Container
    title Container View — Production VPS

    Container(web, "flipkart-web", "Next.js 15", "Dashboard UI, /api proxy")
    Container(api, "flipkart-api", "Express 5", "REST, Socket.io, workers")
    ContainerDb(pg, "postgres", "PostgreSQL 17", "Domain data")
    ContainerDb(redis, "redis", "Redis 7", "BullMQ")
    Container(nginx, "nginx", "Reverse proxy", "TLS termination")

    Rel(nginx, web, "HTTPS :443")
    Rel(web, api, "HTTP internal :4000")
    Rel(api, pg, "Prisma")
    Rel(api, redis, "BullMQ")
```

## 3. Monorepo structure

```
flipkart-automation-suite/
├── apps/
│   ├── api/          # Express API + BullMQ workers
│   └── web/          # Next.js dashboard
├── packages/
│   ├── database/     # Prisma schema + client
│   └── automation/   # Playwright RPA library
├── android/sms-listener/  # OTP APK (Kotlin)
├── scripts/          # deploy-to-vps.ps1
└── docs/knowledge-base/   # This KB
```

## 4. Architectural principles

| Principle | Implementation |
|-----------|----------------|
| Separation of concerns | UI ≠ API ≠ RPA ≠ DB package |
| Async heavy work | BullMQ for checkout and SuperCoin |
| Defense in depth | JWT + RBAC + row ownership |
| Same-origin API | Next.js rewrites `/api/*` to Express |
| Secrets at rest | AES-256-GCM for cards, account passwords |
| Idempotent deploy | Tar extract + docker compose rebuild |

## 5. Data flow — checkout

```mermaid
sequenceDiagram
    participant U as Operator
    participant W as Web
    participant A as API
    participant Q as Redis/BullMQ
    participant B as CheckoutBot
    participant F as Flipkart
    participant O as OTP (APK/Webhook)

    U->>W: Submit checkout form
    W->>A: POST /api/order-runs
    A->>Q: Enqueue job
    A-->>W: 201 run id
    Q->>B: Worker picks job
    B->>F: Playwright login
    B->>O: waitForOtp
    O-->>B: OTP resolved
    B->>F: Cart + pay + place
    B->>A: Update OrderRun status
    A-->>W: Socket.io order:status
```

## 6. Technology decisions

See [ADR Index](ADR-INDEX.md) for rationale on monorepo, BullMQ, Prisma, Playwright, and tar-deploy.

## 7. Deployment topology

| Environment | Host | Path |
|-------------|------|------|
| Local dev | localhost | docker-compose.yml in repo |
| Production | flightpath-vps | `/opt/platform` compose stack |

Production URLs:
- Web: `https://flipkart.flightpath.co.in`
- OTP platform: `https://otp.flightpath.co.in`

## 8. Cross-cutting concerns

| Concern | Location |
|---------|----------|
| Auth | `apps/api/src/lib/auth.ts`, `middleware/auth.ts` |
| RBAC | `apps/api/src/lib/rbac.ts` |
| Ownership | `apps/api/src/lib/ownership.ts` |
| Errors | `middleware/error-handler.ts` (Zod → 400) |
| Logging | `pino-http` on API |
| Real-time | `socket.ts` |

## 9. Future architecture (Phase C+)

- Tenant-scoped `ownerScope` + `tenantId` filters
- Dedicated worker containers (scale horizontally)
- OpenAPI-generated client SDK for desktop app
- Migration-based schema (replace `db push` in prod)
