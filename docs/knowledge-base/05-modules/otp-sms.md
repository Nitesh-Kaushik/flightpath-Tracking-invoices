# Module: OTP & SMS (Flipkart integration)

## Business Purpose

Deliver Flipkart login OTPs from Android SMS to the automation worker in near real-time, using either the **central OTP Platform** (`sms-otp-forwarder`) or legacy webhook paths.

**Primary path (2026+):** Account `otpKey` (`FP-…`) synced from https://otp.flightpath.co.in → PC/worker polls OTP Platform → checkout bot receives OTP.

## Functional Overview

| Flow | Description |
|------|-------------|
| OTP Platform sync | Admin runs sync-otp-keys; `Account.otpKey` populated |
| Worker wait | `OtpSessionManager` creates session; polls OTP platform or webhook |
| APK webhook (legacy) | POST `/api/webhook/otp` with shared secret |
| Admin SMS module | `/api/otp-platform/*` requires `smsApk` permission |

## Technical Overview

| Layer | Files |
|-------|-------|
| Webhook ingest | `apps/api/src/routes/webhook.ts` |
| OTP sessions | `apps/api/src/routes/otp-sessions.ts` |
| OTP platform proxy | `apps/api/src/routes/otp-platform.ts` |
| Session manager | `packages/automation/src/otp-session-manager.ts` |
| Account sync | `apps/api/src/routes/accounts.ts` (`sync-otp-keys`) |
| External service | [OTP Platform Server](otp-platform-server.md) |

## Architecture Diagram

```mermaid
flowchart TB
    subgraph OTPPlatform[sms-otp-forwarder]
        Wait[GET /v1/otp/wait]
        In[POST /v1/otp/in]
    end
    subgraph FlipkartAPI
        WH[/api/webhook/otp]
        OSM[OtpSessionManager]
        Bot[FlipkartCheckoutBot]
    end
    APK[Phone APK] --> In
    Bot --> OSM
    OSM -->|preferred| Wait
    OSM -->|fallback| WH
    APK -.->|legacy| WH
    Bot --> Bot
```

## Database Tables Used

- `Account` — `otpKey`, `mobile`, `passwordEnc`
- `OtpSession` — pending/received OTP for order runs
- `ApkSession` — device heartbeat (legacy APK path)

## APIs Used

| Path | Auth | Purpose |
|------|------|---------|
| POST `/api/webhook/otp` | X-Webhook-Secret | Legacy APK OTP ingest |
| POST `/api/webhook/apk/heartbeat` | X-Webhook-Secret | Device liveness |
| GET `/api/otp-sessions` | JWT | List sessions |
| `/api/otp-platform/*` | JWT + `smsApk` | Proxy to OTP platform admin |
| POST `/api/accounts/sync-otp-keys` | JWT | Pull FP- keys from OTP platform |

OTP Platform public APIs: see [otp-platform-server.md §6](otp-platform-server.md#6-apis-used).

## Sequence — OTP delivery (OTP Platform path)

```mermaid
sequenceDiagram
    participant Bot as CheckoutBot
    participant M as OtpSessionManager
    participant OTP as otp.flightpath.co.in
    participant APK as Phone APK

    Bot->>M: waitForOtp(account)
    M->>OTP: GET /v1/otp/wait?key=FP-…
    APK->>OTP: POST /v1/otp/in
    OTP-->>M: { otp }
    M-->>Bot: otp string
```

## Business Rules

1. Prefer `Account.otpKey` over legacy channel when set.
2. Webhook secret must match `OTP_WEBHOOK_SECRET` env on Flipkart API.
3. OTP sessions expire per `OtpSession.expiresAt`.
4. Rate limit webhook OTP endpoint (5/min recommended).

## Security Considerations

- Webhook secret required on ingest endpoints
- Never log full OTP in production info logs
- OTP Platform admin credentials in env only (`OTP_PLATFORM_ADMIN_*`)

## Performance Considerations

- Long-poll blocks worker thread — use reasonable timeout (120s default)
- Parallel order runs need distinct accounts/keys

## Logging & Monitoring

- API: pino HTTP logs on webhook hits
- Worker: job failure reason on OTP timeout
- Monitor: OTP timeout rate in notifications (`OTP_TIMEOUT` type)

## Failure Scenarios & Troubleshooting

| Issue | Fix |
|-------|-----|
| OTP timeout | Verify phone APK signed in + listening; key matches `Account.otpKey` |
| Wrong OTP parsed | Check `FLIPKART_OTP_REGEX` in otp-session-manager |
| Key missing on account | Run `sync-otp-keys`; user must exist on OTP platform |
| Webhook 401 | Align `OTP_WEBHOOK_SECRET` with phone/server config |

## Testing Strategy

- **Unit:** OtpSessionManager state transitions (mock fetch)
- **Integration:** POST webhook test OTP → session resolves
- **E2E:** Single order run with test account + real SMS

## Future Enhancements

- Remove legacy webhook path when all phones on OTP Platform v1.6+
- Push OTP via Socket.IO instead of poll

## Related

- [OTP Platform Server (full module)](otp-platform-server.md)
- [Accounts module](accounts.md)
