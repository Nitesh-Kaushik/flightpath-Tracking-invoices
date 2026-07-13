# Dashboard Design

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

The Dashboard provides a centralized operational view of the entire Flipkart Automation Suite.

It enables users to monitor procurement, automation, payments, inventory, invoices, warehouse operations, reports, and overall system health from one place.

The dashboard shall be role-based, responsive, and configurable.

---

# Dashboard Architecture

```mermaid
flowchart LR

Database

-->

API

-->

Dashboard Service

-->

Widgets

-->

Charts

-->

KPIs

-->

Users
```

---

# Dashboard Objectives

- Provide real-time business visibility
- Monitor automation health
- Track financial performance
- Reduce navigation
- Highlight exceptions
- Improve operational efficiency

---

# Dashboard Types

| Dashboard | Users |
|------------|------|
| Executive Dashboard | Super Admin |
| Admin Dashboard | Admin |
| Operations Dashboard | User |
| Finance Dashboard | Finance |
| Warehouse Dashboard | Warehouse |
| Audit Dashboard | Auditor |

---

# Executive Dashboard

Displays

## KPI Cards

- Total Orders
- Today's Orders
- Orders in Queue
- Orders Running
- Successful Orders
- Failed Orders
- Total Spend
- Monthly Spend
- Wallet Balance
- Super Coins
- Coupons Available
- Gift Cards Available
- Inventory Count
- Active Users
- Active Flipkart Accounts
- Active Tenants

---

## Executive Charts

- Orders by Status
- Purchase Trend
- Monthly Spend
- User Productivity
- Tenant Comparison
- Coupon Savings
- Wallet Usage
- Super Coin Usage
- Payment Method Distribution

---

# Admin Dashboard

Displays

- User Activity
- Queue Status
- Active Browsers
- Inventory Summary
- Login Status
- Automation Success Rate
- Recent Orders
- Failed Orders

---

# Operations Dashboard

Displays

- My Orders
- Pending Orders
- Running Orders
- Completed Orders
- Failed Orders
- Queue Position
- Today's Spend
- Notifications

---

# Finance Dashboard

Displays

- Cards
- Wallet
- Gift Cards
- Super Coins
- Coupon Savings
- Payment Summary
- Invoice Summary
- GST Summary
- Monthly Spend

---

# Warehouse Dashboard

Displays

- Out for Delivery
- Pending Dispatch
- Delivered Today
- Cancelled Orders
- Delivery List
- Tracking Status

Supports

Excel Export

---

# Auditor Dashboard

Displays

- Audit Logs
- Login History
- Order History
- Financial Reports
- Activity Reports

Read Only

---

# Dashboard Widgets

Widgets include

- KPI Cards
- Charts
- Tables
- Notifications
- Quick Actions
- Recent Activity
- Alerts

---

# KPI Cards

Recommended cards

- Inventory
- Orders
- Running Automation
- Today's Spend
- Monthly Spend
- Wallet
- Super Coins
- Gift Cards
- Coupons
- Active Users
- Active Accounts

Each card displays

- Current Value
- Daily Change
- Trend Indicator

---

# Charts

Recommended charts

## Orders

- Status Distribution
- Daily Orders
- Monthly Orders

## Finance

- Monthly Spend
- Coupon Savings
- Wallet Usage
- Payment Method Split

## Inventory

- Stock Levels
- Warehouse Distribution

## Automation

- Success Rate
- Failure Rate
- Queue Length
- Average Processing Time

---

# Queue Monitoring

Displays

- Pending
- Ready
- Running
- Retry
- Failed
- Completed

Supports

- Pause Queue
- Resume Queue
- Retry Failed Orders

(Admin only)

---

# Automation Health

Displays

- Worker Status
- Browser Status
- Queue Health
- Last Successful Order
- Current Worker Count
- Average Execution Time

---

# Notifications Panel

Shows

- Failed Orders
- Low Wallet Balance
- Coupon Expiry
- Gift Card Expiry
- Card Expiry
- OCR Failure
- Invoice Ready

---

# Recent Activity

Displays

- User Login
- Orders
- Invoice Uploads
- Queue Events
- Automation Logs

---

# Global Search

Supports

- Orders
- Products
- Invoices
- Users
- Accounts
- Coupons
- Gift Cards

---

# Filters

Available Filters

- Tenant
- User
- Date
- Account
- Warehouse
- Order Status
- Automation Status

---

# Quick Actions

Users may

- Create Checkout
- Import Excel
- Refresh Wallet
- Refresh Super Coins
- Add Coupon
- Add Gift Card
- Upload Invoice
- Retry Failed Order

---

# Dashboard Layout

```text
-------------------------------------------------------

Top Navigation

-------------------------------------------------------

Sidebar

|

Dashboard

|

KPIs

|

Charts

|

Recent Activity

|

Notifications

-------------------------------------------------------

Footer
```

---

# Mobile Dashboard

Supports

- KPI Cards
- Notifications
- Order Status
- Quick Actions

Responsive Design Required

---

# Refresh Strategy

Dashboard refresh options

- Manual
- Auto Refresh
- WebSocket (Future)

Recommended

30–60 seconds for operational widgets.

---

# Dashboard Permissions

Visibility depends on

- Role
- Tenant
- Module Permissions

No user shall view unauthorized data.

---

# Performance

Dashboard should load within

2–3 seconds

Recommended

- Lazy Loading
- Widget Caching
- API Pagination
- Aggregated Queries

---

# Future Enhancements

- AI Insights
- Predictive Analytics
- Voice Search
- Custom Widgets
- Saved Dashboard Layouts
- Dark Mode
- Mobile App Dashboard

---

# Best Practices

- Show actionable information.
- Highlight exceptions first.
- Avoid overwhelming users.
- Keep widgets configurable.
- Support drill-down from every KPI.

---

# Next Document

➡️ **12_API_Design.md**