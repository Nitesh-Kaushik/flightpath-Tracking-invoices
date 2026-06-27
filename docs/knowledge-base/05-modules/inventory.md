# Module: Inventory

## Business Purpose
SKU-level ledger: purchased, assigned, returned quantities for commerce operations.

## APIs
Full CRUD + import/export at `/api/inventory` — permission: `inventory`

## Database
`InventoryItem` — `@@unique([sku, ownerId])`

## UI
`/management/inventory`

## Business rules
Available qty = purchased − assigned + returned

## Testing
Import CSV, verify available column calculation
