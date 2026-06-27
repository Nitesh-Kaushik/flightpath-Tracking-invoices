# Module: Auth & RBAC

## Business Purpose

Authenticate operators and enforce role-based access so members cannot see or mutate other members' commerce data. Super-admins retain platform-wide control including tenants and SMS APK integration.

## Functional Overview

- Login with email/password (JWT access + refresh tokens)
- OTP platform fallback for configured admin emails
- Self-service credential change (email, password, display name)
- Three roles: SUPER_ADMIN, ADMIN, MEMBER
- Per-module permission flags on MemberPermission
- Row-level isolation via `ownerId` for members

## Technical Overview

| Layer | Files |
|-------|-------|
| API routes | `apps/api/src/routes/auth.ts` |
| JWT/bcrypt | `apps/api/src/lib/auth.ts` |
| RBAC helpers | `apps/api/src/lib/rbac.ts` |
| Ownership | `apps/api/src/lib/ownership.ts` |
| Middleware | `apps/api/src/middleware/auth.ts` |
| Web | `apps/web/src/context/auth-context.tsx`, `app/login/page.tsx`, `app/settings/account/page.tsx` |

## Architecture Diagram

```mermaid
flowchart TB
    Login[POST /api/auth/login] --> Verify{Password valid?}
    Verify -->|yes| JWT[Sign tokens]
    Verify -->|no| OTP[OTP platform fallback]
    OTP --> JWT
    JWT --> Client[Store in localStorage]
    Client --> API[Bearer on apiFetch]
    API --> MW[requireAuth + requirePermission]
    MW --> Route[Route handler]
    Route --> Own{assertOwnsRecord?}
```

## Database Tables Used

- `User` — credentials, role, tenantId
- `MemberPermission` — module flags

## APIs Used

| Method | Path | Auth |
|--------|------|------|
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/refresh` | Refresh token |
| GET | `/api/auth/me` | JWT |
| PATCH | `/api/auth/credentials` | JWT |

## Folder Structure

```
apps/api/src/
  lib/auth.ts, rbac.ts, ownership.ts
  middleware/auth.ts
  routes/auth.ts
apps/web/src/
  context/auth-context.tsx
  app/login/page.tsx
  app/settings/account/page.tsx
```

## File Responsibilities

| File | Responsibility |
|------|----------------|
| `auth.ts` (lib) | `hashPassword`, `verifyPassword`, `signAccessToken`, `signRefreshToken`, types |
| `rbac.ts` | `ownerScope`, `hasModulePermission`, role helpers |
| `ownership.ts` | `assertOwnsRecord` for 7 ownable models |
| `auth.ts` (routes) | Login, refresh, me, credentials, bootstrap |

## Function Reference

### `hasModulePermission(user, key)` — `rbac.ts`

| Param | Type | Description |
|-------|------|-------------|
| user | AuthUser | From JWT |
| key | PermissionKey | e.g. `flipkartAccounts` |
| **Returns** | boolean | Super-admin: always true; admin: all except smsApk/tenants |

### `ownerScope(user)` — `rbac.ts`

| **Returns** | `{}` or `{ ownerId: string }` | Prisma where clause |

### `assertOwnsRecord(user, model, id, res)` — `ownership.ts`

| **Returns** | boolean | false if 404 already sent |

### `PATCH /api/auth/credentials`

| Body field | Required | Validation |
|------------|----------|------------|
| currentPassword | yes | Must match bcrypt hash |
| newEmail | no | Unique email |
| newPassword | no | Min length via schema |
| name | no | Display name |

**Errors:** 403 wrong password, 409 email taken

## Sequence Diagram — Login

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web
    participant A as API
    participant DB as PostgreSQL

    U->>W: email + password
    W->>A: POST /api/auth/login
    A->>DB: find user
    A->>A: verifyPassword
    A-->>W: accessToken + refreshToken + user
    W->>W: localStorage + auth context
```

## Business Rules

- BR-AUTH-1: Inactive users cannot login
- BR-AUTH-2: Credential change requires current password
- BR-AUTH-3: OTP fallback may overwrite passwordHash if OTP credentials used (see Security)
- BR-AUTH-4: Seed does not reset password unless `SEED_ADMIN_FORCE_SYNC=true`

## Security Considerations

- Passwords stored as bcrypt (12 rounds)
- JWT secrets from env (`JWT_SECRET`, `JWT_REFRESH_SECRET`)
- Members get 404 (not 403) on others' records to prevent enumeration
- HTTPS required in production

## Performance Considerations

- User+permissions loaded once per request in `requireAuth`
- Consider caching permissions if request volume grows

## Logging & Monitoring

- Failed logins return 401 (log at reverse proxy)
- Credential changes should be audited (extend `AuditLog` usage)

## Common Failures

| Symptom | Cause | Fix |
|---------|-------|-----|
| Login works locally, fails prod | Wrong `FLIPKART_ADMIN_PASSWORD` / changed via UI | Use current email+password from settings |
| 401 after 15m | Access token expired | Refresh token flow or re-login |
| Member sees empty lists | No `ownerId` on legacy rows | Backfill ownerId or admin import |

## Testing Strategy

**Unit:** `hasModulePermission`, `ownerScope`, password hash roundtrip  
**Integration:** login → me → protected route; member cannot PATCH another's account  
**E2E:** settings page credential change → re-login

## Future Enhancements

- MFA / TOTP
- Audit log on credential change
- Tenant-scoped admin roles
