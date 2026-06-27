# Security Handbook

## Threat model (summary)

| Threat | Mitigation |
|--------|------------|
| Credential theft | AES at rest, HTTPS, no secrets in API responses |
| Unauthorized data access | JWT + RBAC + ownerId scope |
| Webhook abuse | Shared secret + rate limit |
| SQL injection | Prisma parameterized queries |
| XSS | React escaping; avoid dangerouslySetInnerHTML |
| Session hijack | Short JWT TTL; secure storage |

## Authentication

- bcrypt password hashing (cost 12)
- JWT access + refresh tokens
- Admin longer session TTL (12h access)

## Encryption at rest

| Data | Mechanism | Key |
|------|-----------|-----|
| Card PAN/CVV | AES-256-GCM | ENCRYPTION_KEY |
| Gift card | AES-256-GCM | ENCRYPTION_KEY |
| Account password | AES-256-GCM (passwordEnc) | ENCRYPTION_KEY |

**Key management:** 64-char hex in production vault; never commit to git.

## Authorization

- Super-admin: all modules + tenants + smsApk
- Admin: all data, restricted modules
- Member: own records only; 404 on others' IDs

## Network security

- TLS at nginx
- Postgres/Redis internal Docker network only
- CORS allowlist from SOCKET_CORS_ORIGIN

## Webhook security

Header: `x-webhook-secret` must match `OTP_WEBHOOK_SECRET`
Rate limit: 5 req/min on `/api/webhook/otp`

## Secure development practices

- Never log passwords, OTPs, or decrypted card data
- Use `stripSecrets` on account API responses
- Validate all input with Zod
- Run `npm audit` on dependency updates

## Credential change persistence

UI changes persist in DB; not overwritten on restart unless `SEED_ADMIN_FORCE_SYNC=true`.

**Caution:** OTP platform login fallback can overwrite passwordHash if used with OTP credentials.

## Incident response

1. Rotate JWT_SECRET (forces re-login)
2. Rotate ENCRYPTION_KEY only with re-encryption plan
3. Disable compromised user via members toggle
4. Review AuditLog (extend instrumentation as needed)

## Compliance notes

- Operators must have authority to use stored payment instruments
- PII: emails, phones, addresses in OrderRun — protect backups accordingly
