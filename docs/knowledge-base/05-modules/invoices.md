# Module: Invoices

## Business Purpose
Parse Flipkart invoice PDFs into structured records for finance reconciliation and export.

## APIs
- `GET /api/invoices` — list (permission: `invoiceOrders`)
- `POST /api/invoices/parse` — multipart PDF upload (permission: `invoices`)

## Key files
- `apps/api/src/routes/invoices.ts`
- `packages/automation/src/invoice-parser.ts` — `parseInvoicePdf`, `invoicesToExcel`

## Functions
| Function | Params | Returns |
|----------|--------|---------|
| `parseInvoicePdf` | buffer, sourceFile | ParsedInvoice |
| `invoicesToExcel` | invoices[] | Buffer (xlsx) |

## Testing
Fixture PDFs in test assets; verify GST/order field extraction
