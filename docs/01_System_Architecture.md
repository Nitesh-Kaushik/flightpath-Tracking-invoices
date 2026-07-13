# System Architecture

> Flipkart Automation Suite

Version: 1.0

---

# Overview

The Flipkart Automation Suite follows a modular enterprise architecture that separates the User Interface, Business Logic, Automation Engine, Database, and Reporting into independent layers.

The architecture is designed to support:

- Multi Tenant
- Multi User
- Multiple Flipkart Accounts
- High Volume Order Processing
- Automation using Playwright
- Excel Import & Export
- OCR Invoice Processing
- Dashboard Analytics
- Secure Payment Management

---

# High Level Architecture

```mermaid
flowchart TB

User["👤 User"]

User --> UI["React Dashboard"]

UI --> API["Node.js API"]

API --> Auth["Authentication"]

API --> Checkout["Checkout Service"]

API --> Inventory["Inventory Service"]

API --> Orders["Order Service"]

API --> Payment["Payment Service"]

API --> Reports["Reporting Service"]

API --> Invoice["Invoice Service"]

API --> Automation["Automation Engine"]

Automation --> Queue["Processing Queue"]

Queue --> Playwright["Playwright Browser"]

Playwright --> Flipkart["Flipkart"]

API --> Database[(PostgreSQL)]

Invoice --> OCR["OCR Engine"]

OCR --> Database

Reports --> Database
```

---

# Layered Architecture

```text
Presentation Layer

↓

Business Layer

↓

Automation Layer

↓

Data Layer

↓

External Services
```

---

## 1 Presentation Layer

Contains the complete web application.

Modules

- Dashboard
- Checkout
- Inventory
- Reports
- Tracking
- Settings
- Cards
- Gift Cards
- Coupons

Technology

- React
- Material UI
- TypeScript

---

## 2 Business Layer

Contains all business logic.

Responsible for

- Validation
- Order Rules
- Coupon Logic
- Wallet Logic
- Gift Card Logic
- User Permissions
- Tenant Isolation

Technology

- Node.js
- Express

---

## 3 Automation Layer

Responsible for browser automation.

Technology

- Playwright

Responsibilities

- Login
- Session Management
- Product Search
- Add To Cart
- Coupon Application
- Wallet Usage
- Super Coin Usage
- Payment
- Order Placement
- Invoice Download

---

## 4 Data Layer

Stores

- Users
- Orders
- Inventory
- Flipkart Accounts
- Cards
- Wallet
- Coupons
- Gift Cards
- Reports
- Audit Logs

Technology

- PostgreSQL

---

## 5 External Layer

External systems

- Flipkart
- Email
- Excel Files
- PDF Invoices

---

# Component Architecture

```mermaid
graph LR

Dashboard

Dashboard --> Inventory

Dashboard --> Orders

Dashboard --> Tracking

Dashboard --> Reports

Dashboard --> Users

Dashboard --> Accounts

Dashboard --> Coupons

Dashboard --> Cards

Dashboard --> Wallet

Dashboard --> Invoice

Dashboard --> Automation
```

---

# Automation Architecture

```mermaid
flowchart LR

Checkout

↓

Queue

↓

Playwright

↓

Login

↓

Cart

↓

Coupon

↓

Wallet

↓

Super Coins

↓

Payment

↓

Order Success

↓

Invoice Download

↓

Tracking
```

---

# Database Communication

```mermaid
flowchart LR

React

↓

Node API

↓

PostgreSQL

↓

Automation

↓

Flipkart

↓

Update Database

↓

Dashboard
```

---

# Security Architecture

Authentication

↓

Authorization

↓

Role Validation

↓

Tenant Validation

↓

Business Validation

↓

Automation Execution

↓

Logging

↓

Audit Trail

---

# User Roles

Super Admin

- Full System Access

Admin

- Tenant Administration

Finance

- Cards
- Invoices

Warehouse

- Delivery
- Tracking

User

- Checkout
- Orders

---

# Processing Flow

```mermaid
sequenceDiagram

participant U as User

participant D as Dashboard

participant API

participant PW as Playwright

participant FK as Flipkart

U->>D: Create Order

D->>API: Submit

API->>PW: Queue Order

PW->>FK: Login

PW->>FK: Search Product

PW->>FK: Apply Coupon

PW->>FK: Payment

FK-->>PW: Order ID

PW-->>API: Success

API-->>D: Update Dashboard
```

---

# Folder Structure

```text
src/

controllers/

services/

routes/

middleware/

automation/

database/

utils/

config/

public/

uploads/

reports/

logs/

tests/

docs/
```

---

# Scalability

Supports

- Multiple Browsers
- Queue Processing
- Bulk Orders
- Multi Tenant
- Multiple Users
- Multiple Flipkart Accounts

---

# Future Architecture

- Redis Queue
- Docker
- Kubernetes
- Microservices
- REST API
- Mobile App
- AI Recommendation Engine
- WhatsApp Integration

---

# Next Document

➡️ 02_End_to_End_Flow.md