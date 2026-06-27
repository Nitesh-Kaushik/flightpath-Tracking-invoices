# Module: Settings & Notifications

## Business Purpose
Tune order worker concurrency and surface system notifications to operators.

## APIs
- `GET/PATCH /api/settings/concurrency` — JWT
- `GET /api/settings/apk-status` — JWT

## Database
`SystemSetting` key `concurrent_orders`; `Notification` table

## Real-time
`socket.ts` — `notification` events; dashboard subscribes

## Note
Concurrency change requires worker restart to take effect (read once at `startWorker()`)

## Testing
PATCH concurrency → verify SystemSetting row
