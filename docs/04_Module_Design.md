# Module Design Document

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

This document describes every functional module of the Flipkart Automation Suite, its responsibilities, relationships, business rules, validations, and planned APIs.

The platform follows a modular architecture where each module performs a specific business function while interacting through common services.

---

# Complete Module Map

```mermaid
graph TD

Dashboard

Dashboard --> Tenants
Dashboard --> Users
Dashboard --> Accounts
Dashboard --> Inventory
Dashboard --> Cards
Dashboard --> GiftCards
Dashboard --> Coupons
Dashboard --> Wallet
Dashboard --> Checkout
Dashboard --> Orders
Dashboard --> Tracking
Dashboard --> Invoice
Dashboard --> Reports
Dashboard --> Settings
Dashboard --> Notifications
Dashboard --> AuditLogs
Dashboard --> Scheduler
```

---

# Module Interaction

```mermaid
flowchart LR

Inventory --> Checkout

Cards --> Checkout

Wallet --> Checkout

Coupons --> Checkout

GiftCards --> Checkout

Checkout --> Automation

Automation --> Tracking

Tracking --> Invoice

Invoice --> Reports

Reports --> Dashboard
```

---

# 1 Dashboard Module

## Purpose

Provide complete operational visibility.

## Screens

- Home
- KPI Dashboard
- Activity Feed
- Charts
- Notifications

## Features

- Daily Purchases
- Monthly Purchases
- Orders
- Deliveries
- Inventory
- Wallet
- Super Coins
- User Activity

## Business Rules

Dashboard shall display only information accessible to the logged-in user's role.

---

# 2 Tenant Module

## Purpose

Separate businesses and data.

## Functions

- Create Tenant
- Update Tenant
- Disable Tenant
- Assign Users
- Configure Tenant Settings

## Business Rules

Each tenant maintains independent:

- Inventory
- Accounts
- Orders
- Reports
- Cards
- Wallets

Cross-tenant access is prohibited unless granted to Super Admin.

---

# 3 User Module

## Purpose

Manage users and permissions.

## Functions

- Create User
- Update User
- Disable User
- Password Reset
- Role Assignment

## Roles

- Super Admin
- Admin
- User
- Finance
- Warehouse
- Auditor

---

# 4 Flipkart Account Module

## Purpose

Manage buyer accounts.

## Features

- Single Login
- Multiple Login
- Bulk Login
- Session Monitoring
- Account Status

## Display

- Mobile
- Email
- Wallet
- Super Coins
- Gift Cards
- Last Login
- Session Status

Newest login appears first.

---

# 5 Inventory Module

## Purpose

Maintain products and stock.

## Features

- Product Master
- Stock Levels
- Warehouse Mapping
- Import Excel
- Export Excel
- Search
- Filters

## Fields

- SKU
- Product
- Brand
- Quantity
- Cost
- Warehouse
- Status

---

# 6 Cards Module

## Purpose

Manage payment cards.

## Functions

- Add Card
- Update Card
- Disable Card
- Import Excel
- Assign Card

## Security

- Encrypt card details
- Mask PAN
- Restrict visibility by role

---

# 7 Gift Card Module

## Purpose

Manage Flipkart gift cards.

## Functions

- Add
- Import
- Balance Check
- Expiry Tracking
- Assign to Account

Automation can consume gift cards during checkout when enabled.

---

# 8 Coupon Module

## Purpose

Manage promotional offers.

## Functions

- Add Coupon
- Import Coupons
- Enable/Disable
- Expiry
- Category Restrictions

## Business Rules

The platform may:

- Apply manually selected coupon, or
- Automatically choose the best eligible coupon.

---

# 9 Wallet Module

## Purpose

Track Flipkart wallet balances.

## Functions

- Synchronize Wallet
- Refresh Balance
- View History

Wallet balance shall be stored with timestamps for historical reporting.

---

# 10 Super Coins Module

## Purpose

Synchronize and manage Super Coins.

## Functions

- Refresh
- Balance History
- Usage Tracking

Super Coin usage is configurable during checkout.

---

# 11 Checkout Module

## Purpose

Prepare orders for automation.

## Functions

- Manual Checkout
- Bulk Import
- Queue Creation
- Payment Selection

## Inputs

- Account
- Product
- Quantity
- Address
- Card
- Wallet
- Gift Card
- Coupon
- Super Coins
- Notes
- Priority

## Validations

- Account active
- Payment method available
- Inventory valid (if tracked)
- Coupon eligible
- Wallet balance sufficient (if selected)

---

# 12 Automation Module

## Purpose

Execute browser automation.

## Responsibilities

- Launch Browser
- Login
- Search Product
- Add to Cart
- Apply Coupon
- Apply Wallet
- Apply Gift Card
- Apply Super Coins
- Payment
- Order
- Capture Order ID
- Download Invoice

## Outputs

- Order ID
- Screenshots
- Logs
- Status

---

# 13 Queue Module

## Purpose

Control automation workload.

## Statuses

- Pending
- Ready
- Running
- Retry
- Completed
- Failed

## Benefits

- Retry logic
- Parallel workers
- Scheduling
- Load balancing

---

# 14 Tracking Module

## Purpose

Monitor order lifecycle.

## Statuses

Pending

↓

Processing

↓

Ordered

↓

Packed

↓

Shipped

↓

Out for Delivery

↓

Delivered

↓

Cancelled

↓

Returned

↓

Failed

Warehouse users focus primarily on "Out for Delivery".

---

# 15 Invoice Module

## Purpose

Manage invoice lifecycle.

## Functions

- Upload
- Download
- OCR
- Search
- Export

## OCR Output

- Invoice Number
- GST
- Date
- Product
- Quantity
- Tax
- Total

---

# 16 Reports Module

## Purpose

Business intelligence.

## Reports

- Daily
- Monthly
- User
- Tenant
- Finance
- Inventory
- Wallet
- Coupon
- Gift Card

Supports Excel and PDF export.

---

# 17 Notification Module

## Purpose

Notify users of important events.

## Events

- Order Success
- Order Failure
- Wallet Low
- Coupon Expiry
- Gift Card Expiry
- Automation Completed
- Invoice Downloaded

Future channels:

- Email
- WhatsApp
- Push Notifications

---

# 18 Audit Log Module

## Purpose

Maintain complete activity history.

## Logged Data

- User
- Tenant
- Module
- Action
- Timestamp
- Previous Value
- New Value

Audit entries are immutable.

---

# 19 Scheduler Module (Future)

## Purpose

Automate recurring background tasks.

## Planned Jobs

- Wallet Refresh
- Super Coin Refresh
- Invoice Downloads
- Order Status Sync
- Coupon Refresh
- Gift Card Balance Check
- Report Generation

---

# Module Dependency Matrix

| Module | Depends On |
|----------|------------|
| Dashboard | Reports, Orders, Inventory |
| Checkout | Inventory, Accounts, Cards |
| Automation | Checkout |
| Tracking | Automation |
| Invoice | Tracking |
| Reports | All Business Modules |
| Notifications | Orders, Automation |
| Scheduler | Automation, Tracking |

---

# Design Principles

The system follows these principles:

- Modular Architecture
- Loose Coupling
- High Cohesion
- Role-Based Access
- Multi-Tenant Isolation
- Queue-Based Processing
- Reusable Components
- Secure by Design
- Scalable Services

---

# Next Document

➡️ **05_Database_Design.md**