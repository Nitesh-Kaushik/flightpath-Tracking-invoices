# Tracking Module

Order tracking views, fast-track entries, export, return/refund updates, and Flipkart sync runs.

Mounted at `/api/tracking`.

## Sync runs

| Method | Path | Notes |
|--------|------|--------|
| GET | `/sync` | Last 20 sync runs for the caller |
| POST | `/sync` | Start Run (account + period) |
| POST | `/sync/:id/cancel` | Stop an active run |
| POST | `/sync/cancel-all` | Stop all active runs |
| DELETE | `/sync/:id` | Permanently remove a run (cancels first if still active) |

List endpoints enrich Qty / Amount / Payment / Status from linked `OrderRun` and `InvoiceRecord` when the scraper left them empty.
