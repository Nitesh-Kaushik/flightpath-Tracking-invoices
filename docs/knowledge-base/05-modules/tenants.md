# Module: Tenants

## Business Purpose
Foundation for multi-client organizations (Phase B). Super-admin manages tenant registry.

## APIs
`/api/tenants` — GET all with permission; POST/PATCH/DELETE super-admin only

## Database
`Tenant`, `User.tenantId`, `InventoryItem.tenantId`

## Limitation (Phase B)
`ownerScope` is not tenant-aware — full isolation is Phase C

## Business rules
Cannot delete tenant with assigned users

## Testing
Super-admin CRUD; admin receives 403 on create
