# API Reference

Full machine-readable spec: [openapi.yaml](openapi.yaml)

## Base URLs

| Context | URL |
|---------|-----|
| Browser (production) | `https://flipkart.flightpath.co.in/api/*` |
| Direct API | `http://127.0.0.1:4000/api/*` |

## Authentication

```
Authorization: Bearer <accessToken>
```

Obtain via `POST /api/auth/login`. Refresh via `POST /api/auth/refresh`.

## Permission model

Most routes require JWT + module permission. See [auth-rbac module](../05-modules/auth-rbac.md).

| Permission key | Routes |
|----------------|--------|
| flipkartAccounts | /api/accounts/* |
| checkout | POST /api/order-runs |
| processingOrders | GET /api/order-runs, retry, manual OTP |
| tracking | /api/tracking/* |
| inventory | /api/inventory/* |
| members | /api/members/* |
| tenants | /api/tenants/* |
| smsApk | /api/otp-platform/* |

## Endpoint count

**70** HTTP endpoints + `/health` — see exploration in repo `apps/api/src/routes/`.

## Export endpoints

Return `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`:
- `/api/accounts/export`
- `/api/cards/export`
- `/api/gift-cards/export`
- `/api/coupons/export`
- `/api/tracking/export`
- `/api/inventory/export`

## Webhooks

| Endpoint | Header | Body |
|----------|--------|------|
| POST /api/webhook/otp | x-webhook-secret | OTP payload |
| POST /api/webhook/apk/heartbeat | x-webhook-secret | device heartbeat |

## Socket.io events

| Event | Payload |
|-------|---------|
| order:status | runId, status, meta |
| notification | type, title, message |

## Error format

```json
{ "error": "Human readable message" }
```

Zod validation failures return 400 with details in message.
