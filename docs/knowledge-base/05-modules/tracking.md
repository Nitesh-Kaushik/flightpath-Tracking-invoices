# Module: Tracking & Returns

## Business Purpose
Consolidate order tracking from automation and manual fast-track entry; manage return/refund status for operations reporting.

## APIs
| Method | Path |
|--------|------|
| GET | `/api/tracking/recent`, `/fast`, `/merged` |
| POST | `/api/tracking/fast` |
| GET | `/api/tracking/export` |
| PATCH | `/api/tracking/:id/return-refund` |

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
- Merged view combines sources
- Members scoped by ownerId

## Testing
PATCH return/refund → verify export contains new values
