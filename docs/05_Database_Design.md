# Database Design

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

This document defines the database architecture, entities, relationships, indexing strategy, and multi-tenant data model for the Flipkart Automation Suite.

The platform is designed using PostgreSQL with a normalized schema to ensure scalability, security, and maintainability.

---

# Database Overview

Database Type

PostgreSQL

Architecture

Relational Database

Design

Normalized (3NF)

Supports

- Multi Tenant
- Multi User
- Audit Logs
- Order History
- Queue Processing
- OCR Data
- Reporting
- Automation Logs

---

# High-Level ER Diagram

```mermaid
erDiagram

TENANTS ||--o{ USERS : owns
TENANTS ||--o{ FLIPKART_ACCOUNTS : owns
TENANTS ||--o{ INVENTORY : owns
TENANTS ||--o{ ORDERS : owns

USERS ||--o{ ORDERS : creates

FLIPKART_ACCOUNTS ||--o{ ORDERS : processes

ORDERS ||--o{ PAYMENTS : uses

ORDERS ||--o{ TRACKING : updates

ORDERS ||--o{ INVOICES : generates

ORDERS ||--o{ AUTOMATION_LOGS : creates

CARDS ||--o{ PAYMENTS : selected

COUPONS ||--o{ PAYMENTS : applied

GIFT_CARDS ||--o{ PAYMENTS : applied

WALLETS ||--o{ PAYMENTS : wallet

SUPER_COINS ||--o{ PAYMENTS : coins
```

---

# Core Tables

## tenants

Stores tenant information.

Fields

- id
- name
- code
- status
- created_at
- updated_at

---

## users

Stores application users.

Fields

- id
- tenant_id
- role_id
- full_name
- email
- mobile
- password_hash
- status
- last_login
- created_at

Indexes

- email
- tenant_id

---

## roles

Stores RBAC roles.

Fields

- id
- name
- description

Examples

- Super Admin
- Admin
- Finance
- Warehouse
- User
- Auditor

---

## permissions

Stores application permissions.

Fields

- id
- module
- action

Examples

Inventory.View

Inventory.Edit

Orders.Create

Orders.Delete

---

## role_permissions

Maps permissions to roles.

---

## user_permissions

Optional user-specific permission overrides.

---

## flipkart_accounts

Fields

- id
- tenant_id
- email
- mobile
- password_reference
- wallet_balance
- super_coins
- gift_balance
- session_status
- last_login

Indexes

- tenant_id
- mobile

---

## inventory

Fields

- id
- tenant_id
- sku
- product_name
- brand
- warehouse_id
- quantity
- buying_price
- selling_price
- status

Indexes

- sku
- brand

---

## warehouses

Stores warehouse information.

Fields

- id
- tenant_id
- warehouse_name
- address
- city
- state

---

## cards

Fields

- id
- tenant_id
- bank
- card_type
- last_four_digits
- expiry
- encrypted_card_data
- status

Sensitive values must never be stored in plain text.

---

## gift_cards

Fields

- id
- tenant_id
- code
- balance
- expiry_date
- status

---

## coupons

Fields

- id
- tenant_id
- coupon_code
- description
- minimum_order
- maximum_discount
- expiry_date
- active

---

## wallets

Fields

- id
- account_id
- balance
- last_updated

---

## super_coins

Fields

- id
- account_id
- balance
- last_updated

---

## checkout

Temporary checkout queue before automation.

Fields

- id
- tenant_id
- created_by
- account_id
- payment_mode
- notes
- priority
- status

---

## checkout_items

Fields

- id
- checkout_id
- product_name
- quantity
- price

Supports multiple products in one checkout.

---

## orders

Fields

- id
- tenant_id
- checkout_id
- order_number
- flipkart_account
- payment_id
- status
- subtotal
- discount
- total
- ordered_at

Indexes

- order_number
- ordered_at

---

## payments

Fields

- id
- order_id
- card_id
- wallet_used
- gift_card_used
- coupon_used
- super_coin_used
- payment_mode
- final_amount

---

## tracking

Fields

- id
- order_id
- courier
- tracking_number
- expected_delivery
- current_status
- updated_at

---

## invoices

Fields

- id
- order_id
- invoice_number
- invoice_date
- gst_number
- subtotal
- tax
- total
- pdf_path

---

## invoice_items

Stores invoice products.

Fields

- id
- invoice_id
- product_name
- quantity
- rate
- tax
- amount

---

## automation_queue

Stores pending automation jobs.

Statuses

- Pending
- Ready
- Running
- Retry
- Completed
- Failed

---

## automation_logs

Stores Playwright execution logs.

Fields

- id
- queue_id
- browser
- screenshot
- log
- status
- started_at
- finished_at

---

## notifications

Stores system notifications.

Fields

- id
- user_id
- title
- message
- type
- read
- created_at

---

## audit_logs

Stores complete activity history.

Fields

- id
- tenant_id
- user_id
- module
- action
- old_value
- new_value
- ip_address
- created_at

Audit logs are immutable.

---

# Database Relationships

```mermaid
flowchart LR

Tenant

-->Users

-->Accounts

-->Inventory

-->Orders

Orders

-->Payments

-->Tracking

-->Invoices

-->AutomationLogs
```

---

# Multi-Tenant Strategy

Every business table shall include:

tenant_id

except:

- roles
- permissions
- system_settings

This ensures strict tenant isolation.

---

# Index Strategy

Recommended indexes:

- tenant_id
- order_number
- sku
- mobile
- invoice_number
- tracking_number
- created_at
- status

Composite indexes:

- tenant_id + status
- tenant_id + created_at
- account_id + last_updated

---

# History Tables

Recommended history tables:

- wallet_history
- super_coin_history
- inventory_history
- order_history
- payment_history
- login_history

No operational data should be permanently lost.

---

# Performance Recommendations

- UUIDs for public references
- Batch inserts for imports
- Pagination on reports
- Partition large audit tables
- Archive old logs
- Use connection pooling
- Cache dashboard summaries

---

# Backup Strategy

- Daily backup
- Weekly full backup
- Point-in-time recovery
- Off-site storage

---

# Future Enhancements

- Redis cache
- Event store
- Kafka integration
- Read replicas
- Data warehouse
- BI reporting layer

---

# Next Document

➡️ 06_User_Roles_and_Permissions.md