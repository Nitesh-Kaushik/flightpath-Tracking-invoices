# Flipkart Automation Suite

> Enterprise Multi-Tenant Procurement & Order Automation Platform

**Start here (layman — structure, DB, APIs, deps, merits/demerits):**  
[CURRENT_SYSTEM_OVERVIEW.md](./CURRENT_SYSTEM_OVERVIEW.md)

---

## Overview

The **Flipkart Automation Suite** is an enterprise-grade automation platform developed for **FlightPath Infogain** to streamline procurement, order placement, payment management, inventory tracking, invoice processing, and reporting for Flipkart purchases.

The platform supports multiple tenants, multiple users, multiple Flipkart accounts, and automated order processing through Playwright.

---

# Objectives

- Automate Flipkart procurement workflow
- Reduce manual order processing
- Support multiple Flipkart accounts
- Manage multiple payment methods
- Centralize procurement operations
- Improve reporting and visibility
- Scale to enterprise-level order volumes

---

# Key Features

## Dashboard

- Inventory Summary
- Orders in Progress
- Today's Deliveries
- Daily Purchases
- Monthly Purchases
- Total Amount Spent
- Wallet Balance
- Super Coins
- Gift Cards
- Coupons
- Active Users
- Active Flipkart Accounts

---

## Tenant Management

- Multi Tenant
- Complete Data Isolation
- Individual Reports
- Individual Users
- Individual Flipkart Accounts

---

## User Management

- Role Based Access
- Admin
- User
- Warehouse
- Finance

---

## Flipkart Accounts

- Single Login
- Bulk Login
- Multiple Active Accounts
- Session Management
- Account Health

---

## Inventory

- Products
- SKU
- Quantity
- Warehouse
- Import Excel
- Export Excel

---

## Cards

- Credit Cards
- Debit Cards
- Import Cards
- Encryption
- Masked Display

---

## Gift Cards

- Store Gift Cards
- Apply Automatically
- Balance Tracking
- Import Excel

---

## Coupons

- Coupon Library
- Best Coupon Selection
- Manual Selection
- Expiry Tracking

---

## Wallet & Super Coins

- Current Wallet Balance
- Current Super Coins
- Refresh from Flipkart
- History Tracking

---

## Checkout

Supports

- Single Order
- Bulk Orders
- Excel Import
- Coupon Selection
- Gift Card Selection
- Wallet Usage
- Super Coin Usage
- Payment Method Selection

---

## Automation Engine

Playwright Automation

- Login
- Search Product
- Add to Cart
- Apply Coupon
- Apply Gift Card
- Apply Wallet
- Apply Super Coins
- Payment
- Order Placement
- Screenshot
- Logging

---

## Tracking

Order Status

- Pending
- Processing
- Ordered
- Packed
- Shipped
- Out for Delivery
- Delivered
- Cancelled
- Returned

---

## Invoice Management

- Upload PDF
- OCR
- Excel Export
- Search
- Download

---

## Reports

- Daily
- Weekly
- Monthly
- Tenant Reports
- User Reports
- Finance Reports
- Inventory Reports

---

# Documentation

| Document | Description |
|------------|-------------|
| 01_System_Architecture.md | Complete Architecture |
| 02_End_to_End_Flow.md | Business Flow |
| 03_Functional_Requirements.md | Functional Specification |
| 04_Module_Design.md | Module Documentation |
| 05_Database_Design.md | Database Structure |
| 06_User_Roles_and_Permissions.md | User Roles |
| 07_Automation_Engine.md | Automation Engine |
| 08_Order_Processing.md | Processing Flow |
| 09_Payment_System.md | Cards, Wallet & Coupons |
| 10_Invoice_Module.md | OCR & Invoice |
| 11_Dashboard.md | Dashboard Documentation |
| 12_API_Design.md | Future APIs |
| 13_Roadmap.md | Product Roadmap |
| 14_SRS.md | Software Requirements Specification |

---

# High Level Workflow

```mermaid
flowchart LR

A[Dashboard]

-->B[Checkout]

-->C[Automation Queue]

-->D[Playwright Engine]

-->E[Flipkart]

-->F[Order Placement]

-->G[Tracking]

-->H[Invoice Download]

-->I[Reports]
```

---

# System Modules

```mermaid
graph TD

Dashboard

Dashboard --> Users

Dashboard --> Tenants

Dashboard --> Inventory

Dashboard --> Cards

Dashboard --> GiftCards

Dashboard --> Coupons

Dashboard --> Wallet

Dashboard --> Checkout

Dashboard --> Automation

Dashboard --> Tracking

Dashboard --> Invoice

Dashboard --> Reports

Dashboard --> Settings
```

---

# Technology Stack

## Frontend

- React
- TypeScript
- Material UI

## Backend

- Node.js
- Express.js

## Automation

- Playwright

## Database

- PostgreSQL

## Authentication

- JWT

## Hosting

- Docker
- Linux Server

---

# Version

Current Version

**v1.0**

---

# Status

🚧 Under Development

---

# Developed For

**FlightPath Infogain**

Enterprise Procurement Automation Platform

---

# Next Document

➡️ **01_System_Architecture.md**