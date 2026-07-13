# User Roles & Permissions

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

This document defines the authorization model for the Flipkart Automation Suite.

The platform uses **Role-Based Access Control (RBAC)** with optional user-level permission overrides.

Goals:

- Secure access
- Tenant isolation
- Easy administration
- Future scalability

---

# Authorization Architecture

```mermaid
flowchart LR

User

-->

Role

-->

Permissions

-->

Modules

-->

Actions
```

---

# Role Hierarchy

```mermaid
graph TD

SuperAdmin

-->Admin

Admin

-->Finance

Admin

-->Warehouse

Admin

-->User

Auditor
```

---

# User Types

| Role | Purpose |
|-------|----------|
| Super Admin | Complete platform administration |
| Admin | Tenant administration |
| User | Daily procurement operations |
| Finance | Cards, invoices, payments |
| Warehouse | Delivery operations |
| Auditor | Read-only access |

---

# Permission Model

Each permission consists of

```
Module

+

Action
```

Example

```
Inventory.View

Inventory.Create

Inventory.Edit

Inventory.Delete
```

---

# Standard Actions

Every module supports

- View
- Create
- Update
- Delete
- Import
- Export
- Approve
- Execute
- Assign

---

# Modules

- Dashboard
- Users
- Roles
- Tenants
- Inventory
- Flipkart Accounts
- Cards
- Gift Cards
- Coupons
- Wallet
- Super Coins
- Checkout
- Orders
- Tracking
- Invoice
- Reports
- Automation
- Notifications
- Audit Logs
- Settings

---

# Super Admin

Full permissions.

Can

- Create Tenants
- Delete Tenants
- Create Admins
- Modify Roles
- Configure System
- Access Every Module
- View Every Report
- Execute Automation
- View Audit Logs

Cannot be restricted.

---

# Admin

Can

- Manage Users
- Manage Inventory
- Manage Accounts
- Manage Orders
- Manage Reports
- Configure Tenant
- Execute Automation

Cannot

- Modify Super Admin
- Access Other Tenants

---

# User

Can

- Dashboard
- Checkout
- Orders
- Inventory View
- Tracking
- Reports (Assigned)

Cannot

- Create Users
- Modify Roles
- Configure System

---

# Finance

Can

- Cards
- Wallet
- Gift Cards
- Coupons
- Invoice
- Payments
- Finance Reports

Cannot

- Automation Settings
- User Administration

---

# Warehouse

Can

- Tracking
- Out For Delivery
- Delivery Reports
- Export Delivery List

Cannot

- Payment
- Cards
- Coupons
- Automation

---

# Auditor

Read-only access.

Can View

- Reports
- Orders
- Invoices
- Audit Logs

Cannot

- Modify Data

---

# Permission Matrix

| Module | Super Admin | Admin | User | Finance | Warehouse | Auditor |
|----------|------------|-------|------|----------|------------|----------|
| Dashboard | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Users | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ |
| Tenants | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ |
| Inventory | ✔ | ✔ | View | View | View | View |
| Accounts | ✔ | ✔ | View | View | ✖ | View |
| Cards | ✔ | ✔ | ✖ | ✔ | ✖ | View |
| Gift Cards | ✔ | ✔ | View | ✔ | ✖ | View |
| Coupons | ✔ | ✔ | View | ✔ | ✖ | View |
| Wallet | ✔ | ✔ | View | ✔ | ✖ | View |
| Super Coins | ✔ | ✔ | View | ✔ | ✖ | View |
| Checkout | ✔ | ✔ | ✔ | ✔ | ✖ | View |
| Automation | ✔ | ✔ | Execute | ✖ | ✖ | View |
| Orders | ✔ | ✔ | ✔ | ✔ | View | View |
| Tracking | ✔ | ✔ | View | View | ✔ | View |
| Invoice | ✔ | ✔ | View | ✔ | View | View |
| Reports | ✔ | ✔ | Assigned | ✔ | Assigned | ✔ |
| Audit Logs | ✔ | ✔ | ✖ | ✖ | ✖ | ✔ |
| Settings | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ |

---

# Tenant Isolation

Every request validates

```
JWT

↓

User

↓

Role

↓

Tenant

↓

Permission

↓

Business Rule

↓

Execute
```

Users never access data belonging to another tenant.

---

# Permission Evaluation

```mermaid
flowchart TD

Login

-->

JWT

-->

Role

-->

Permission

-->

Tenant

-->

Business Validation

-->

Module Access
```

---

# Approval Workflow (Future)

High-value orders may require approval.

Example

```
User

↓

Submit Order

↓

Manager Approval

↓

Automation Queue

↓

Processing
```

Approval thresholds should be configurable.

---

# Session Management

The system shall:

- Expire inactive sessions
- Support secure logout
- Prevent concurrent session misuse (configurable)
- Log login history
- Record failed login attempts

---

# Security Policies

- Password hashing
- JWT authentication
- HTTPS only
- Audit logging
- Tenant isolation
- Principle of least privilege

---

# Recommended Future Roles

- Procurement Manager
- Operations Manager
- Support Engineer
- Automation Operator
- Reporting Analyst
- API User
- Integration Service Account

---

# Best Practices

- Never grant direct database access to end users.
- Use permissions instead of hard-coded role checks.
- Audit all sensitive operations.
- Review role assignments regularly.
- Keep system configuration restricted to administrators.

---

# Next Document

➡️ **07_Automation_Engine.md**