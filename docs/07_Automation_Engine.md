# Automation Engine Design

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

The Automation Engine is responsible for executing all browser-based procurement activities on Flipkart.

It transforms checkout requests into successfully completed orders while maintaining reliability, security, logging, retry capability, and full auditability.

The engine is designed for enterprise-scale automation with support for multiple users, tenants, accounts, browsers, and concurrent workers.

---

# Architecture Overview

```mermaid
flowchart LR

Checkout

-->

Queue Manager

-->

Worker Manager

-->

Browser Pool

-->

Session Manager

-->

Playwright Engine

-->

Flipkart

-->

Order Response

-->

Tracking

-->

Invoice

-->

Reports
```

---

# Major Components

| Component | Responsibility |
|------------|---------------|
| Queue Manager | Stores automation jobs |
| Worker Manager | Assigns jobs to workers |
| Browser Pool | Maintains browser instances |
| Session Manager | Reuses authenticated sessions |
| Playwright Engine | Executes browser automation |
| Retry Engine | Handles failures |
| Screenshot Service | Captures evidence |
| Logging Service | Saves execution logs |
| Notification Service | Sends alerts |
| Health Monitor | Tracks automation status |

---

# Automation Lifecycle

```mermaid
flowchart TD

Checkout Created

-->

Validation

-->

Queue

-->

Worker Assignment

-->

Launch Browser

-->

Login

-->

Navigate

-->

Search Product

-->

Add To Cart

-->

Apply Offers

-->

Payment

-->

Place Order

-->

Capture Order

-->

Download Invoice

-->

Update Database

-->

Complete
```

---

# Queue Manager

Purpose

Manage all automation requests.

Queue States

```
Pending

↓

Ready

↓

Running

↓

Completed
```

Failure Flow

```
Running

↓

Failed

↓

Retry

↓

Completed

or

Permanent Failure
```

---

# Worker Manager

Responsibilities

- Assign automation jobs
- Load balancing
- Parallel execution
- Worker monitoring
- Queue prioritization

Future Support

- Multiple automation servers
- Horizontal scaling

---

# Browser Pool

Purpose

Avoid launching a new browser for every order.

Benefits

- Faster execution
- Lower memory usage
- Better throughput

Browser Types

- Chromium
- Chrome
- Edge

Future

- Firefox
- WebKit

---

# Session Manager

Purpose

Maintain authenticated Flipkart sessions.

Stores

- Login status
- Cookies
- Local Storage
- Session expiry
- Last activity

Benefits

- Faster automation
- Fewer OTP requests
- Reduced login frequency

---

# Login Flow

```mermaid
sequenceDiagram

User->>Queue: Submit Order

Queue->>Worker: Start

Worker->>Session: Session Available?

alt Valid Session

Session-->>Worker: Reuse

else Login Required

Worker->>Flipkart: Login

Flipkart-->>Worker: OTP

Worker->>User: Request OTP

User-->>Worker: OTP

Worker->>Flipkart: Verify OTP

end

Worker->>Automation: Continue
```

---

# Checkout Processing

The engine receives:

- Flipkart Account
- Products
- Quantity
- Delivery Address
- Payment Method
- Coupon
- Gift Card
- Wallet
- Super Coins

Validation occurs before browser launch.

---

# Product Search

Steps

1. Open Flipkart
2. Search product
3. Verify product
4. Verify price
5. Verify availability

If validation fails

Automation stops.

---

# Cart Management

Supports

- Add Product
- Remove Product
- Update Quantity
- Multiple Products

Validation

- Quantity
- Price
- Availability

---

# Offer Engine

Order of execution

```
Coupon

↓

Gift Card

↓

Wallet

↓

Super Coins
```

Rules

- Respect user selections
- Validate eligibility
- Record applied discounts

---

# Payment Engine

Supports

- Credit Card
- Debit Card
- Wallet
- Gift Card
- UPI (future)
- Net Banking (future)

Security

Sensitive payment data is never logged.

---

# Order Placement

The engine captures

- Order ID
- Amount
- Discounts
- Payment Mode
- Timestamp
- Confirmation Screenshot

---

# Tracking Synchronization

Immediately after order placement

Update

- Order Status
- Tracking
- Dashboard
- Reports

---

# Invoice Download

Automation downloads

- Invoice PDF

Stores

- File
- Metadata

Triggers OCR.

---

# Screenshot Service

Captures

- Login
- Cart
- Payment
- Success
- Failure
- Invoice

Screenshots are linked to the automation log.

---

# Retry Engine

Retries

- Network failures
- Browser crashes
- Timeout errors

Does NOT retry

- Invalid OTP
- Invalid payment
- Product unavailable
- Business validation failures

Configurable retry count.

---

# Logging Service

Stores

- Worker ID
- Browser
- Start Time
- End Time
- Duration
- Status
- Errors
- Screenshots
- Order ID

---

# Error Recovery

```mermaid
flowchart TD

Failure

-->

Capture Screenshot

-->

Save Logs

-->

Retry Eligible?

Yes

-->

Retry

No

-->

Manual Review
```

---

# Manual Review Queue

Orders enter manual review when:

- OTP not received
- Payment declined
- Product unavailable
- Coupon invalid
- Browser unrecoverable
- Unexpected Flipkart UI changes

Operators can review and restart.

---

# Notifications

Notify on

- Queue Complete
- Order Success
- Order Failure
- Invoice Downloaded
- Retry Required

Future

- WhatsApp
- Email
- Slack
- Microsoft Teams

---

# Health Monitoring

Dashboard should display

- Active Workers
- Queue Size
- Running Orders
- Failed Orders
- Browser Health
- Average Processing Time
- Success Rate

---

# Scalability

Supports

- Multiple Workers
- Multiple Browsers
- Parallel Orders
- Multi Tenant
- Multi User
- Horizontal Scaling

---

# Future Enhancements

- AI-assisted retries
- CAPTCHA detection
- Browser clustering
- Distributed workers
- Kubernetes deployment
- API-based procurement
- Headless browser farm

---

# Best Practices

- Never hard-code selectors.
- Use Page Object Model.
- Separate business rules from browser automation.
- Store screenshots for every completed order.
- Make automation idempotent where possible.
- Fail safely and provide meaningful diagnostics.

---

# Next Document

➡️ **08_Order_Processing.md**