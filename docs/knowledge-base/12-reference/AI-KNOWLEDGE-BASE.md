# AI Knowledge Base — Autonomous Agent Reference

## Mission

Enable coding agents to modify the Commerce Automation Platform without human clarification for routine tasks.

## Canonical paths

```
REPO_ROOT=flipkart-automation-suite/
OTP_REPO=../sms-otp-forwarder/
PLATFORM_KB=../../workspace/project-docs/COMMERCE-PLATFORM-KB.md
SCHEMA=packages/database/prisma/schema.prisma
API_ENTRY=apps/api/src/index.ts
WEB_ENTRY=apps/web/src/app/
AUTOMATION=packages/automation/src/
KB=docs/knowledge-base/
OTP_KB=../sms-otp-forwarder/docs/knowledge-base/
OTP_MODULE=docs/knowledge-base/05-modules/otp-platform-server.md
```

## Decision tree: where to change

```mermaid
flowchart TD
    Q{What changed?}
    Q -->|DB field| S[schema.prisma + db push + DATABASE-DICTIONARY.md]
    Q -->|REST endpoint| R[routes/*.ts + openapi.yaml + module doc]
    Q -->|UI page| W[app/**/page.tsx + sidebar permissions]
    Q -->|Flipkart bot| B[packages/automation + worker.ts]
    Q -->|Permission| RB[rbac.ts + members + auth-context + seed]
    Q -->|OTP platform / APK| O[sms-otp-forwarder + otp-platform-server.md]
    Q -->|Deploy| D[deploy-to-vps.ps1 + DEPLOYMENT.md]
```

## Invariants (never violate)

1. Members must use `ownerScope` on lists and `assertOwnsRecord` on mutations
2. Never return `password`, `passwordEnc`, or card ciphertext in JSON
3. Browser must call `/api/*` same-origin — not cross-origin API URL
4. `ENCRYPTION_KEY` required for card/account encryption in prod
6. Zod validate all POST/PATCH bodies
7. After schema change: `npm run db:push` locally, document in KB

## Module → route map (quick lookup)

| Permission | Route file |
|------------|------------|
| flipkartAccounts | routes/accounts.ts |
| checkout / processingOrders | routes/order-runs.ts |
| couponsSuperCoins | routes/coupons.ts |
| tracking | routes/tracking.ts |
| inventory | routes/inventory.ts |
| tenants | routes/tenants.ts |
| members | routes/members.ts |
| smsApk | routes/otp-platform.ts |

## Test commands

```bash
npm run build
npm run db:push
npx prisma validate --schema=packages/database/prisma/schema.prisma
```

## Production facts

- URL: https://flipkart.flightpath.co.in
- Deploy: tar via scripts/deploy-to-vps.ps1 (not git pull on VPS)
- API container runs db:push + seed + worker on start
- Phase C gap: tenant isolation not enforced in ownerScope

## When stuck

1. Read module doc in `05-modules/`
2. Read ADR-INDEX for design rationale
3. Check OPERATIONS-RUNBOOK for runtime symptoms
4. Grep route path in `apps/api/src/routes/`

## Doc update obligation

Any PR that changes behavior must update corresponding KB files in the same change set. See MAINTENANCE.md.
