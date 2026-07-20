# Module: Tracking & Returns

## Business Purpose
Consolidate order tracking from automation and manual fast-track entry; manage return/refund status for operations reporting.

## APIs
| Method | Path |
|--------|------|
| GET | `/api/tracking/recent`, `/fast`, `/merged` — paginated (`page`, `pageSize`, max 200) |
| POST | `/api/tracking/fast` |
| GET | `/api/tracking/export` |
| PATCH | `/api/tracking/:id/return-refund` |
| POST | `/api/tracking/sync` — account + period → Chrome login + Instamail OTP + scrape |
| GET | `/api/tracking/sync` |
| POST | `/api/tracking/sync/:id/cancel`, `/sync/cancel-all` |

## Database
`TrackingEntry` — `ReturnStatus`, `RefundStatus`, `returnNotes`

## Key files
- `apps/api/src/routes/tracking.ts`
- `apps/web/src/app/workspace/tracking/page.tsx`
- `packages/automation/src/tracking-scraper.ts`

## Export columns
Includes return/refund fields in master XLSX report

## Business rules
- FastTrack manual add by Flipkart order ID
- Merged view combines sources (paginated)
- Members scoped by ownerId
- Sync Run: Chrome login + Instamail/SMS/manual OTP (DB-polled across API↔worker) + period scrape → TrackingEntry

## Testing
PATCH return/refund → verify export contains new values
Tracking Run → Submit OTP on page while Chrome waits → login continues
