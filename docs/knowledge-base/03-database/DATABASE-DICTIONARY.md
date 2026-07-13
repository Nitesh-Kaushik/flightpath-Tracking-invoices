# Database Dictionary

**Engine:** PostgreSQL 17  
**ORM:** Prisma 6.x  
**Database name:** `flipkart_suite`

---

## User

| Column | Type | Nullable | Description |
|--------|------|----------|-------------|
| id | cuid | PK | Internal ID |
| email | string | UK | Login email |
| passwordHash | string | | bcrypt hash |
| name | string | | Display name |
| role | UserRole | | SUPER_ADMIN, ADMIN, MEMBER |
| tenantId | string | FK→Tenant | Optional tenant (Phase B) |
| isActive | boolean | | Soft disable |
| createdAt | datetime | | |
| updatedAt | datetime | | |

---

## MemberPermission

One row per user. Boolean flags for sidebar modules.

| Column | Default (member) | Admin override |
|--------|------------------|----------------|
| dashboard | true | all true except smsApk, tenants |
| members | false | true |
| flipkartAccounts | true | true |
| couponsSuperCoins | true | true |
| checkout | true | true |
| processingOrders | true | true |
| tracking | true | true |
| inventory | false | true |
| tenants | false | super-admin only |

---

## Account

| Column | Type | Notes |
|--------|------|-------|
| email | UK | Flipkart login |
| domainEmail, gmail | string? | Reference emails |
| mobile | string? | OTP routing phone |
| otpKey | string? | FP- key from OTP platform |
| password | string | Legacy plaintext (migrate away) |
| passwordEnc | string? | AES encrypted Flipkart password |
| accountType | AccountType | Gmail, GmailRedirect, DomainMain, Rediff |
| proxyUrl | string? | Playwright proxy |
| storageState | JSON? | Playwright session blob |
| superCoinBalance | int? | Cached balance |
| superCoinUpdatedAt | datetime? | Last scrape |
| ownerId | FK→User | RBAC isolation |

---

## Card / GiftCard

Encrypted fields: `cardNoEnc`, `validThruEnc`, `cvvEnc`, `cardPasswordEnc` / `giftCardNoEnc`, `giftCardPasswordEnc`.

Plaintext never returned from API.

---

## OrderRun

| Column | Description |
|--------|-------------|
| productUrl | Flipkart product link |
| quantity, repeatCount | Order sizing |
| paymentOption | COD, Card, GiftCard |
| useSuperCoins, useOneRupeePromo | Offer toggles |
| shipping* | Address fields |
| status | OrderRunStatus enum |
| flipkartOrderId | Result after success |
| ownerId | RBAC |

---

## TrackingEntry

| Column | Description |
|--------|-------------|
| source | Internal, FastTrack, Merged |
| flipkartOrderId | FK to Flipkart order |
| deliveryOtp | Scraped PIN |
| returnStatus | None → Returned pipeline |
| refundStatus | None → Processed pipeline |
| returnNotes | Free text |

---

## InventoryItem

| Column | Description |
|--------|-------------|
| sku | Product SKU |
| productName | Display name |
| purchasedQty | Total bought |
| assignedQty | Allocated to orders |
| returnedQty | Returned count |
| ownerId, tenantId | Isolation |

**Computed:** `available = purchasedQty - assignedQty + returnedQty`

---

## Tenant

| Column | Description |
|--------|-------------|
| code | UK lowercase slug |
| billingEmail | Optional |
| isActive | Enable/disable |

---

## SystemSetting

Key-value JSON store. Known keys:
- `concurrent_orders` → `{ limit: number }`

---

## Enums reference

See `schema.prisma` for full list: `UserRole`, `AccountType`, `AccountStatus`, `PaymentOption`, `OrderRunStatus`, `OtpSessionStatus`, `TrackingSource`, `ReturnStatus`, `RefundStatus`.
