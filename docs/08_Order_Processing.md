# Order Processing Design

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

This document defines the complete lifecycle of an order from creation to closure.

It includes:

- Order creation
- Validation
- Approval (optional)
- Queue processing
- Browser automation
- Tracking
- Warehouse handoff
- Invoice generation
- Order completion
- Failure handling

---

# Complete Order Lifecycle

```mermaid
stateDiagram-v2

[*] --> Draft

Draft --> Validated

Validated --> Approved

Approved --> Queued

Queued --> Running

Running --> Ordered

Ordered --> Packed

Packed --> Shipped

Shipped --> OutForDelivery

OutForDelivery --> Delivered

Running --> Failed

Ordered --> Cancelled

Delivered --> Closed

Failed --> Retry

Retry --> Running
```

---

# Order States

| State | Description |
|--------|-------------|
| Draft | Order created but not submitted |
| Validated | Business validations passed |
| Approved | Approval complete (if enabled) |
| Queued | Waiting for automation |
| Running | Automation in progress |
| Ordered | Successfully placed |
| Packed | Seller packed order |
| Shipped | Courier picked up |
| Out for Delivery | Ready for warehouse/delivery coordination |
| Delivered | Delivered successfully |
| Cancelled | Cancelled before completion |
| Returned | Customer return processed |
| Failed | Automation failed |
| Closed | Lifecycle completed |

---

# Order Creation

Orders can be created by:

- Manual entry
- Excel import
- Bulk upload
- Future API integration

Required fields:

- Tenant
- Flipkart Account
- Product(s)
- Quantity
- Delivery Address
- Payment Method

Optional fields:

- Coupon
- Gift Card
- Wallet
- Super Coins
- Notes
- Priority

---

# Validation Phase

Before entering the queue, the system validates:

- User permissions
- Tenant ownership
- Active Flipkart account
- Product information
- Payment method
- Coupon eligibility
- Wallet balance (if selected)
- Gift card balance (if selected)
- Super Coin availability (if selected)

If validation fails, the order remains in **Draft** with descriptive errors.

---

# Approval Workflow (Optional)

Organizations may configure approval thresholds.

Example:

```mermaid
flowchart TD

Order Created

-->Amount Check

Amount > Threshold?

-- Yes --> Manager Approval

Manager Approval --> Queue

Amount <= Threshold

--> Queue
```

Approvers can:

- Approve
- Reject
- Return for correction

---

# Queue Processing

Validated orders enter the automation queue.

Queue priorities:

- High
- Medium
- Low

Queue manager assigns work to available automation workers.

---

# Automation Execution

Automation performs:

1. Open browser
2. Restore or create session
3. Login (if required)
4. Search product
5. Validate product
6. Add to cart
7. Apply coupon
8. Apply gift card
9. Apply wallet
10. Apply Super Coins
11. Select payment method
12. Place order
13. Capture order ID
14. Save screenshots
15. Download invoice (when available)

---

# Payment Flow

```mermaid
flowchart LR

Card

-->Wallet

-->Gift Card

-->Super Coins

-->Final Payment

-->Order Confirmation
```

Business rules determine which payment sources are applied based on user selections and eligibility.

---

# Success Processing

On successful placement:

The system records:

- Order Number
- Flipkart Order ID
- Timestamp
- Payment Details
- Applied Discounts
- Screenshots
- Automation Log

Dashboard and reports update immediately.

---

# Failure Processing

Failures may occur because of:

- Login failure
- OTP timeout
- CAPTCHA
- Product unavailable
- Price change
- Coupon rejection
- Payment decline
- Network issue
- Browser crash

Each failure records:

- Error type
- Error message
- Screenshot
- Stack trace (technical logs)
- Retry eligibility

---

# Retry Strategy

```mermaid
flowchart TD

Failure

-->Retry Eligible?

Retry Eligible?

-- Yes --> Retry Queue

Retry Queue --> Automation

Retry Eligible?

-- No --> Manual Review
```

Maximum retry count should be configurable.

---

# Tracking Synchronization

The system periodically updates order status from Flipkart.

Supported statuses:

- Ordered
- Packed
- Shipped
- Out for Delivery
- Delivered
- Cancelled
- Returned

Every status change is timestamped and stored in order history.

---

# Warehouse Handoff

Orders reaching **Out for Delivery** become available in the warehouse module.

Warehouse export includes:

- Order ID
- Customer
- Address
- Mobile Number
- Courier
- Tracking Number
- Delivery Date

Exports support Excel and CSV formats.

---

# Invoice Processing

When invoices become available:

1. Download PDF
2. Store file
3. Extract metadata
4. Run OCR (if required)
5. Save invoice details
6. Link invoice to order

Extracted fields:

- Invoice Number
- Invoice Date
- GST
- Product Details
- Quantity
- Tax
- Total Amount

---

# Notifications

Events that generate notifications:

- Order queued
- Automation started
- Order placed
- Order failed
- Retry scheduled
- Invoice downloaded
- Delivered
- Cancelled

Future channels:

- Email
- WhatsApp
- Microsoft Teams
- Slack

---

# Audit Trail

Every transition records:

- Previous state
- New state
- User or automation worker
- Timestamp
- Reason
- Comments (optional)

No status transition should occur without an audit record.

---

# Reporting

Key metrics:

- Orders processed
- Success rate
- Failure rate
- Average processing time
- Retry count
- Coupon savings
- Wallet utilization
- Super Coin utilization

---

# Exceptional Scenarios

The system shall support:

- Manual cancellation before queue execution
- Resume interrupted automation
- Restart failed automation
- Split large bulk imports into batches
- Pause and resume queue processing

---

# Design Principles

- State-driven workflow
- Queue-based processing
- Idempotent automation where possible
- Complete auditability
- Configurable business rules
- Clear error recovery paths

---

# Future Enhancements

- Partial shipment support
- Return and refund workflow
- Order amendments before processing
- AI-assisted issue detection
- Predictive delivery analytics
- Multi-marketplace order orchestration

---

# Next Document

➡️ **09_Payments_Coupons_Wallet.md**