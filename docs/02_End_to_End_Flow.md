# End-to-End Business Flow

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

This document explains the complete business workflow of the Flipkart Automation Suite.

The system automates the entire procurement lifecycle—from user login to invoice download and reporting.

---

# Complete Business Flow

```mermaid
flowchart TD

A[User Login]

-->B[Dashboard]

-->C[Select Tenant]

-->D[Select Flipkart Account]

-->E[Create Checkout]

-->F[Automation Queue]

-->G[Playwright Automation]

-->H[Order Placement]

-->I[Order Tracking]

-->J[Invoice Download]

-->K[Reporting]
```

---

# Business Process

```
Login

↓

Dashboard

↓

Choose Tenant

↓

Choose Flipkart Account

↓

Create Checkout

↓

Validate Payment

↓

Queue Order

↓

Automation

↓

Flipkart

↓

Place Order

↓

Track Order

↓

Download Invoice

↓

Update Dashboard

↓

Reports
```

---

# 1 Login

User logs into the system.

Authentication verifies

- Username
- Password
- User Role
- Tenant
- Permissions

After successful login

Dashboard opens.

---

# 2 Dashboard

Dashboard displays

- Inventory Summary
- Orders in Progress
- Today's Deliveries
- Today's Spend
- Monthly Spend
- Wallet Balance
- Super Coins
- Gift Cards
- Coupons
- Notifications

---

# 3 Tenant Selection

If user belongs to multiple tenants

User selects

- Tenant

System loads

- Inventory
- Flipkart Accounts
- Cards
- Wallet
- Coupons

---

# 4 Flipkart Account Selection

System displays

Newest Login

↓

Previously Logged Accounts

Each account displays

- Mobile Number
- Wallet
- Super Coins
- Gift Cards
- Last Login
- Status

Supports

- Single Selection
- Multiple Selection

---

# 5 Inventory

Inventory screen allows

- View Inventory
- Search Products
- Import Excel
- Export Excel
- Update Stock

---

# 6 Cards

Users can

- Add Card
- Import Cards
- Update Cards
- Disable Cards

Cards remain encrypted.

---

# 7 Gift Cards

Functions

- Add Gift Card

- Import Gift Cards

- Check Balance

- Apply Automatically

---

# 8 Coupons

Users can

- Add Coupon

- Import Coupons

- Enable

- Disable

Automation selects

Best Coupon

or

User Selected Coupon

---

# 9 Wallet

System fetches

- Wallet Balance

- Last Updated

- Available Amount

Refresh options

- Automatic

- Manual

---

# 10 Super Coins

System synchronizes

Current Super Coins

History

Last Updated

---

# 11 Checkout

User creates order

Fields

- Flipkart Account

- Product

- Quantity

- Address

- Card

- Wallet

- Coupon

- Gift Card

- Super Coins

- Payment Mode

Supports

Excel Import

Bulk Orders

---

# Checkout Flow

```mermaid
flowchart TD

Checkout

-->Validate

-->Queue

-->Automation

-->Success
```

---

# 12 Queue

All orders enter

Processing Queue

Status

Pending

↓

Ready

↓

Running

↓

Completed

↓

Failed

---

# Queue Benefits

- Retry Failed Orders

- Parallel Processing

- Scheduled Orders

- Batch Orders

---

# 13 Automation

Automation performs

- Login

- Product Search

- Cart

- Coupon

- Gift Card

- Wallet

- Super Coins

- Payment

- Order

- Screenshot

- Logging

---

# Automation Flow

```mermaid
flowchart LR

Login

-->Search

-->Cart

-->Coupon

-->Wallet

-->SuperCoins

-->Payment

-->PlaceOrder

-->CaptureOrderID

-->Invoice
```

---

# 14 Order Processing

Successful order

System stores

- Order ID

- Amount

- Payment

- Coupon

- Wallet

- Super Coins

- Timestamp

---

# 15 Tracking

Statuses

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

---

# Tracking Dashboard

Displays

- Order Number

- Customer

- Warehouse

- Courier

- Tracking Number

- Expected Delivery

---

# Out for Delivery

Warehouse team exports

Excel

Daily Delivery Sheet

Columns

- Order ID

- Customer

- Mobile

- Address

- Courier

- Tracking

- Delivery Date

---

# 16 Invoice Download

Automation downloads

Invoice PDF

Stores

PDF

Extracts

Invoice Number

GST

Date

Products

Tax

Total

OCR updates database.

---

# Invoice Flow

```mermaid
flowchart TD

Invoice PDF

-->OCR

-->Extract Data

-->Database

-->Reports
```

---

# 17 Reports

Reports update automatically

Dashboard

↓

Daily Reports

↓

Monthly Reports

↓

Finance Reports

↓

Inventory Reports

↓

User Reports

↓

Tenant Reports

---

# 18 Notifications

Notify

- Order Success

- Order Failure

- Wallet Low

- Coupon Expired

- Invoice Downloaded

- Automation Completed

---

# 19 Audit Trail

Every activity records

- User

- Tenant

- Action

- Date

- IP

- Old Value

- New Value

---

# Complete Lifecycle

```mermaid
flowchart TD

Login

-->Dashboard

-->Checkout

-->Queue

-->Automation

-->Flipkart

-->Tracking

-->Invoice

-->Reports

-->Dashboard
```

---

# Future Enhancements

- AI Coupon Selection
- AI Product Suggestions
- WhatsApp Alerts
- ERP Integration
- Mobile App
- Approval Workflow
- Scheduler
- Redis Queue
- Multiple Browsers

---

# Next Document

➡️ 03_Functional_Requirements.md