# Entity-Relationship Diagram

Source of truth: `packages/database/prisma/schema.prisma`

```mermaid
erDiagram
    Tenant ||--o{ User : has
    Tenant ||--o{ InventoryItem : has
    User ||--o| MemberPermission : has
    User ||--o{ Account : owns
    User ||--o{ Card : owns
    User ||--o{ GiftCard : owns
    User ||--o{ OrderRun : owns
    User ||--o{ TrackingEntry : owns
    User ||--o{ InvoiceRecord : owns
    User ||--o{ InventoryItem : owns
    User ||--o{ Notification : receives
    User ||--o{ ApkSession : has
    User ||--o{ AuditLog : performs

    Account ||--o{ Coupon : has
    Account ||--o{ OrderRunAccount : links
    Account ||--o{ TrackingEntry : tracks

    OrderRun ||--o{ OrderRunAccount : uses
    OrderRun ||--o| Card : pays_with
    OrderRun ||--o| GiftCard : pays_with
    OrderRun ||--o{ OtpSession : triggers
    OrderRun ||--o{ TrackingEntry : generates

    User {
        string id PK
        string email UK
        string passwordHash
        UserRole role
        string tenantId FK
    }
    Account {
        string id PK
        string email UK
        string ownerId FK
        string passwordEnc
    }
    OrderRun {
        string id PK
        string ownerId FK
        OrderRunStatus status
    }
    TrackingEntry {
        string id PK
        ReturnStatus returnStatus
        RefundStatus refundStatus
    }
    InventoryItem {
        string id PK
        string sku
        string ownerId FK
    }
    Tenant {
        string id PK
        string code UK
    }
```

## Relationship notes

- **Coupon** belongs to Account (cascade delete); not directly owner-scoped — filtered via account's `ownerId` in API.
- **OrderRunAccount** M:N join between OrderRun and Account with `sortOrder`.
- **OtpSession** optionally linked to OrderRun.
- **MemberPermission** 1:1 with User (`@@unique([userId])`).

## Indexes (high-traffic)

| Model | Index |
|-------|-------|
| User | `tenantId` |
| Account | `ownerId`, `email` (unique) |
| OrderRun | `ownerId`, `status` |
| TrackingEntry | `flipkartOrderId`, `source`, `ownerId` |
| InventoryItem | `sku+ownerId` (unique), `tenantId` |
