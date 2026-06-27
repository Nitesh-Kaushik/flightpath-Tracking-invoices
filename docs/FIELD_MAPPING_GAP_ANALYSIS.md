# Field Mapping & Gap Analysis

Reference folder: `docs/reference/workflow-assets/` (97 PNG + PDF + CSV/XLSX from Downloads)  
Import templates: `docs/samples/`

---

## Excel / CSV → Database (Current Coverage)

### Accounts (`sample_accounts.csv`)

| CSV Column | Prisma `Account` | Import | UI | Status |
|------------|------------------|--------|-----|--------|
| `email` | `email` | ✅ | ✅ | **Done** |
| `domain_email` | `domainEmail` | ✅ | ✅ | **Done** |
| `gmail` | `gmail` | ✅ | ✅ | **Done** |
| `password` | `password` | ✅ | create form | **Done** (encrypt at rest — Phase B) |
| `account_type` | `accountType` | ✅ | ✅ | **Done** (gmail, gmail_redirect, domain_main) |
| `url` | `url` | ✅ | ✅ | **Done** |
| `manual_otp` | `manualOtp` | ✅ | ✅ | **Done** |
| `mobile` | `mobile` | ✅ | ✅ | **Done** |
| `otp_key` | `otpKey` | ✅ | ✅ | **Done** (sync from OTP platform) |
| `proxy_url` | `proxyUrl` | ✅ | ✅ | **Done** |
| `super_coin_balance` | `superCoinBalance` | ✅ | ✅ | **Done** (import + table; scrape worker Phase B) |
| — | `status` | auto | ✅ | **Done** (Active/Failed/Blocked/Cooldown) |
| — | `lastLoginAt` | auto | ✅ | **Done** |
| — | `storageState` | auto | ❌ | **Internal** — Playwright session JSON (not user-facing) |

**Enterprise spec adds:** `mobile`, `username`, `otpKey` mapping → **Phase 2** (`Account.mobile`, `Account.otpKey` FK to OTP platform).

---

### Coupons (`flipkart-sample-coupons.csv`)

| CSV Column | Prisma `Coupon` | Status |
|------------|-----------------|--------|
| `coupon` | `coupon` | **Done** |
| `account` | `accountId` (via email FK) | **Done** |
| — | `super_coins` (export from `Account.superCoinBalance`) | **Done** |

---

### Cards (`cards_sample.csv` — from README)

| CSV Column | Prisma `Card` | Status |
|------------|---------------|--------|
| `bank` | `bank` | **Done** |
| `card_name` | `cardName` | **Done** |
| `card_type` | `cardType` | **Done** |
| `card_no` | `cardNoEnc` | **Done** (AES encrypted) |
| `valid_thru` | `validThruEnc` | **Done** |
| `cvv` | `cvvEnc` | **Done** |
| `card_password` | `cardPasswordEnc` | **Done** |
| `mobile_no` | `mobileNo` | **Done** |
| `corp_id` | `corpId` | **Done** |
| `employee_id` | `employeeId` | **Done** |

---

### Gift Cards (`sample_gifts.csv`)

| CSV Column | Prisma `GiftCard` | Status |
|------------|-------------------|--------|
| `gift_card_no` | `giftCardNoEnc` | **Done** |
| `gift_card_password` | `giftCardPasswordEnc` | **Done** |
| balance | `balance` | **Done** |

---

### Orders / Checkout (`sample_orders.csv`)

| CSV / UI Field | Prisma `OrderRun` | Status |
|----------------|-------------------|--------|
| `product_url` | `productUrl` | **Done** |
| `quantity` | `quantity` | **Done** |
| `repeat_count` | `repeatCount` | **Done** |
| `total_price` | `totalPrice` | **Done** |
| account emails | `accountEmails` + `OrderRunAccount` | **Done** |
| payment option | `paymentOption` | **Done** |
| supercoin flags | `superCoin`, `superCoinOffer` | **Done** |
| `latest_delivery_date` | `latestDeliveryDate` | **Done** |
| address fields | `addressFullName`, `addressMobile`, `pinCode`, `locality`, `fullAddress` | **Done** |
| card / gift card | `cardId`, `giftCardId` | **Done** |
| execution | `status`, `flipkartOrderId`, `errorMessage` | **Done** |

---

### Tracking (screenshots workflow)

| Field | Prisma `TrackingEntry` | Status |
|-------|------------------------|--------|
| Order ID | `flipkartOrderId` | **Done** |
| Product | `orderItemName` | **Done** |
| Amount | `amount` | **Done** |
| Delivery date | `deliveryDate` | **Done** |
| Status | `deliveryStatus` | **Done** |
| Delivery OTP | `deliveryOtp` | **Done** |
| Tracking ID | `trackingId` | **Done** |
| Payment mode | `paymentMode` | **Done** |
| GST / Pincode | `gstNumber`, `pinCode` on TrackingEntry | **Done** + master export |
| Master tracking Excel export | `GET /api/tracking/export` | **Done** |

---

### Invoices

| Field | Prisma `InvoiceRecord` | Status |
|-------|------------------------|--------|
| Order ID | `orderId` | **Done** |
| Invoice no | `invoiceNo` | **Done** |
| Tracking ID | `trackingId` | **Done** |
| Address | `shippingAddress` | **Done** |
| Total / GST | `totalAmount`, `gstAmount`, `gstNumber` | **Done** |
| PDF storage | `pdfUrl`, `pdfPath` | **Done** |

---

### OTP Platform Users (sms-otp-forwarder Excel)

| Excel Column | OTP DB | Flipkart Panel | Status |
|--------------|--------|----------------|--------|
| email | ✅ | ✅ via `/api/otp-platform/users` | **Done** (this sprint) |
| phone | ✅ | ✅ | **Done** |
| name | ✅ | ✅ | **Done** |
| otp_key | ✅ | ✅ | **Done** |
| role | ✅ | ✅ | **Done** |
| status | ✅ | ✅ | **Done** |
| assigned_workstation_code | legacy | deprecated | v2.2 uses OTP keys |

---

## Workflow Parity (from screenshots intent)

```mermaid
flowchart LR
    A[Import Excel/CSV] --> B[(PostgreSQL)]
    B --> C[Checkout Queue]
    C --> D[Playwright Bot]
    D --> E{OTP?}
    E -->|APK| F[SMS OTP Platform]
    E -->|Manual| G[Dashboard Input]
    F --> D
    G --> D
    D --> H[Order Success]
    H --> I[Tracking Scraper]
    H --> J[Invoice Parser]
    I --> B
    J --> B
    B --> K[Reports / Export Anytime]
```

**Implemented:** Import, DB storage, queue, bot, OTP webhook, tracking, invoices, export.  
**Missing vs full enterprise spec:** inventory ledger, returns/refunds, workflow builder, multi-tenant clients, financial ledger, AI assistant.

---

## Priority Backlog (align with screenshots)

| Priority | Item | Effort |
|----------|------|--------|
| P0 | OTP admin in Flipkart panel (login + users list) | ✅ Done |
| P0 | Sample CSVs in `docs/samples/` | ✅ Done |
| P1 | Master tracking Excel (all columns incl. GST, pincode) | ✅ Done |
| P1 | Account `mobile` + `otpKey` link column | ✅ Done |
| P1 | Show all account CSV columns in accounts table | ✅ Done |
| P1 | Phase A field parity checklist | ✅ [PHASE_A_TASKS.md](./PHASE_A_TASKS.md) |
| P2 | Inventory module (qty purchased/assigned/returned) | 1 week |
| P2 | Return/refund statuses | 1 week |
| P3 | Multi-tenant `Tenant` model | 2 weeks |

---

## How to verify field parity

1. Import `docs/samples/sample_accounts.csv` via **Workspace → Flipkart Accounts → Import**
2. Import `docs/samples/flipkart-sample-coupons.csv` via **Coupons & SuperCoins**
3. Export each module and compare column headers to CSV originals
4. OTP users: **Workspace → SMS OTP Platform** (requires `OTP_PLATFORM_URL` in API `.env`)
