# API Design Specification

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

This document defines the REST API architecture for the Flipkart Automation Suite.

The APIs provide secure communication between:

- Web Application
- Mobile Application (Future)
- Automation Engine
- Background Scheduler
- OCR Engine
- External Integrations
- Reporting Services

---

# API Architecture

```mermaid
flowchart LR

Frontend

-->

API Gateway

-->

Authentication

-->

Business Services

Business Services

-->Users

Business Services

-->Inventory

Business Services

-->Orders

Business Services

-->Checkout

Business Services

-->Automation

Business Services

-->Payments

Business Services

-->Invoices

Business Services

-->Reports

Business Services

-->Database
```

---

# API Principles

The APIs shall:

- Follow REST standards
- Return JSON
- Be versioned
- Support pagination
- Support filtering
- Support sorting
- Use HTTPS only

---

# Base URL

```
/api/v1
```

Future versions

```
/api/v2
/api/v3
```

---

# Authentication

Supported methods

- JWT
- Refresh Token

Future

- OAuth2
- SSO
- API Keys

---

# Standard Response

Success

```json
{
  "success": true,
  "message": "Operation completed.",
  "data": {}
}
```

Failure

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": []
}
```

---

# Common Headers

Authorization

```
Bearer <token>
```

Content Type

```
application/json
```

Tenant

```
X-Tenant-ID
```

Request ID

```
X-Request-ID
```

---

# Authentication APIs

POST

```
/auth/login
```

POST

```
/auth/logout
```

POST

```
/auth/refresh
```

GET

```
/auth/profile
```

---

# User APIs

GET

```
/users
```

POST

```
/users
```

PUT

```
/users/{id}
```

DELETE

```
/users/{id}
```

---

# Tenant APIs

GET

```
/tenants
```

POST

```
/tenants
```

PUT

```
/tenants/{id}
```

---

# Inventory APIs

GET

```
/inventory
```

POST

```
/inventory
```

PUT

```
/inventory/{id}
```

DELETE

```
/inventory/{id}
```

POST

```
/inventory/import
```

GET

```
/inventory/export
```

---

# Flipkart Account APIs

GET

```
/accounts
```

POST

```
/accounts
```

POST

```
/accounts/login
```

POST

```
/accounts/login/bulk
```

GET

```
/accounts/status
```

POST

```
/accounts/refresh-wallet
```

POST

```
/accounts/refresh-supercoins
```

---

# Cards APIs

GET

```
/cards
```

POST

```
/cards
```

PUT

```
/cards/{id}
```

DELETE

```
/cards/{id}
```

---

# Gift Card APIs

GET

```
/giftcards
```

POST

```
/giftcards
```

POST

```
/giftcards/import
```

---

# Coupon APIs

GET

```
/coupons
```

POST

```
/coupons
```

POST

```
/coupons/import
```

---

# Checkout APIs

GET

```
/checkout
```

POST

```
/checkout
```

POST

```
/checkout/import
```

POST

```
/checkout/validate
```

---

# Automation APIs

POST

```
/automation/start
```

POST

```
/automation/stop
```

POST

```
/automation/retry
```

GET

```
/automation/status
```

GET

```
/automation/logs
```

GET

```
/automation/workers
```

---

# Queue APIs

GET

```
/queue
```

POST

```
/queue/pause
```

POST

```
/queue/resume
```

POST

```
/queue/retry
```

---

# Orders APIs

GET

```
/orders
```

GET

```
/orders/{id}
```

POST

```
/orders
```

PUT

```
/orders/{id}
```

POST

```
/orders/cancel
```

---

# Tracking APIs

GET

```
/tracking
```

GET

```
/tracking/{id}
```

POST

```
/tracking/sync
```

---

# Invoice APIs

GET

```
/invoices
```

POST

```
/invoices/upload
```

POST

```
/invoices/download
```

POST

```
/invoices/ocr
```

GET

```
/invoices/export
```

---

# Report APIs

GET

```
/reports/dashboard
```

GET

```
/reports/orders
```

GET

```
/reports/inventory
```

GET

```
/reports/payments
```

GET

```
/reports/invoices
```

GET

```
/reports/users
```

---

# Dashboard APIs

GET

```
/dashboard
```

GET

```
/dashboard/widgets
```

GET

```
/dashboard/summary
```

GET

```
/dashboard/notifications
```

---

# Notification APIs

GET

```
/notifications
```

PUT

```
/notifications/read
```

DELETE

```
/notifications/{id}
```

---

# Search APIs

GET

```
/search
```

Supports

- Orders
- Users
- Products
- Invoices
- Coupons
- Accounts

---

# Error Codes

| Code | Description |
|--------|-------------|
| 200 | Success |
| 201 | Created |
| 400 | Validation Error |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict |
| 422 | Business Rule Failed |
| 429 | Too Many Requests |
| 500 | Server Error |

---

# Pagination

Example

```
GET /orders?page=1&pageSize=25
```

---

# Filtering

```
?status=Processing

?tenant=ABC

?date=2026-07-01
```

---

# Sorting

```
?sort=createdAt

?order=desc
```

---

# Security

Every API validates

- JWT
- Tenant
- Permission
- Input
- Business Rules

---

# Logging

Every request logs

- User
- Tenant
- Endpoint
- Duration
- Status Code
- IP Address
- Request ID

---

# Rate Limiting

Recommended

- Login

5/minute

- APIs

100/minute

Configurable

---

# Versioning Strategy

Never break existing APIs.

Introduce

```
/api/v2
```

when breaking changes are required.

---

# Future Integrations

- ERP
- CRM
- GST Software
- WhatsApp
- Email
- SMS
- Mobile App
- Third-party Marketplace APIs

---

# Best Practices

- Keep endpoints resource-oriented.
- Use consistent naming.
- Validate all inputs.
- Return meaningful error messages.
- Never expose internal implementation details.

---

# Next Document

➡️ **13_Future_Roadmap.md**