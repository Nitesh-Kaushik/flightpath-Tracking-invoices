# Payment & Benefits Engine

> Flipkart Automation Suite

Version: 1.0

---

# Purpose

The Payment & Benefits Engine manages every payment source, discount, wallet balance, gift card, coupon, and Super Coin used during order processing.

Its objectives are:

- Secure payment management
- Maximum savings
- Flexible payment configuration
- Complete auditability
- Accurate reporting

---

# Payment Architecture

```mermaid
flowchart LR

Checkout

-->

Payment Engine

Payment Engine

-->Cards

Payment Engine

-->Wallet

Payment Engine

-->Gift Cards

Payment Engine

-->Coupons

Payment Engine

-->Super Coins

Payment Engine

-->

Final Payment

-->

Order Processing
```

---

# Supported Payment Sources

| Source | Status |
|---------|---------|
| Credit Card | Supported |
| Debit Card | Supported |
| Wallet | Supported |
| Gift Card | Supported |
| Super Coins | Supported |
| UPI | Future |
| Net Banking | Future |
| EMI | Future |

---

# Payment Priority

Recommended default order

```text
Coupon

↓

Gift Card

↓

Wallet

↓

Super Coins

↓

Credit/Debit Card
```

This order should remain configurable through System Settings.

---

# Payment Rules

Administrators may configure:

- Enable Wallet
- Enable Super Coins
- Enable Coupons
- Enable Gift Cards
- Maximum Wallet Usage
- Maximum Coin Usage
- Preferred Card
- Default Payment Method

---

# Card Management

## Supported Types

- Credit Card
- Debit Card

## Features

- Add Card
- Edit Card
- Disable Card
- Assign to Tenant
- Assign to User
- Import Excel
- Export Excel

---

# Card Information

Fields

- Bank
- Card Holder
- Last 4 Digits
- Expiry
- Card Type
- Nickname
- Status

Sensitive data shall be encrypted and masked.

---

# Card Security

The platform shall:

- Never display full PAN
- Never log CVV
- Encrypt sensitive fields
- Restrict visibility by role
- Rotate encryption keys when required

---

# Wallet Module

The wallet module stores:

- Current Balance
- Last Updated
- Last Synchronization
- Balance History

Users may:

- Refresh balance manually
- Auto-refresh through scheduler

---

# Wallet Rules

Validation before use:

- Wallet enabled
- Balance available
- Account active

If wallet balance is insufficient:

- Continue with remaining payment source
- Record wallet usage

---

# Gift Cards

Supported Features

- Add Gift Card
- Import Excel
- Assign to Account
- Balance Tracking
- Expiry Tracking
- Disable Card

---

# Gift Card Fields

- Gift Card Number
- Balance
- Expiry
- Status
- Tenant
- Flipkart Account

---

# Gift Card Validation

Before applying:

- Active
- Not expired
- Balance available
- Assigned to selected account (if required)

---

# Coupon Engine

The Coupon Engine manages promotional offers.

Functions

- Add Coupon
- Edit Coupon
- Import Excel
- Activate
- Deactivate

---

# Coupon Fields

- Coupon Code
- Description
- Discount Type
- Discount Value
- Minimum Order
- Maximum Discount
- Start Date
- Expiry Date
- Categories
- Status

---

# Coupon Selection

Users may choose:

- Manual coupon
- Automatic best coupon

Automatic mode evaluates:

- Eligibility
- Savings
- Expiry
- Restrictions

and selects the highest valid discount.

---

# Super Coins

Stores:

- Current Balance
- Last Updated
- History

Users can configure:

- Use Super Coins
- Maximum Super Coin Usage
- Preserve Coins

---

# Discount Calculation

Recommended sequence

```mermaid
flowchart TD

Product Total

-->

Coupon

-->

Gift Card

-->

Wallet

-->

Super Coins

-->

Card Payment

-->

Final Amount
```

---

# Payment Validation

Before payment:

Validate

- Card Active
- Card Available
- Coupon Valid
- Wallet Balance
- Gift Card Balance
- Super Coin Balance

If validation fails:

Stop automation before payment.

---

# Payment Summary

Each order stores

- Order Total
- Coupon Discount
- Gift Card Amount
- Wallet Amount
- Super Coin Amount
- Card Amount
- Final Amount Paid

---

# Excel Import

Supports

Cards

Gift Cards

Coupons

Wallet Adjustments

Super Coin Imports

Import validation includes:

- Duplicate detection
- Missing fields
- Invalid values
- Expired coupons
- Expired gift cards

---

# Payment Reports

Reports include:

- Card Usage
- Wallet Usage
- Coupon Savings
- Gift Card Consumption
- Super Coin Usage
- Monthly Savings
- Payment Method Analysis

---

# Audit Logging

Every financial action records:

- User
- Tenant
- Payment Source
- Previous Value
- New Value
- Timestamp
- Order Reference

No financial transaction should occur without an audit entry.

---

# Reconciliation

Daily reconciliation compares:

- Order Total
- Discounts Applied
- Payment Source Usage
- Invoice Total

Differences generate reconciliation alerts.

---

# Notifications

Notify users when:

- Gift Card expires
- Coupon expires
- Wallet balance is low
- Super Coins refreshed
- Card nearing expiry
- Payment fails

---

# Security

The engine shall implement:

- Role-based access
- Encryption at rest
- Secure transmission
- No CVV storage
- Masked card display
- Audit logging

---

# Future Enhancements

- UPI integration
- Net Banking
- EMI support
- Dynamic payment routing
- AI savings recommendation
- Offer simulation before checkout
- Multiple gift cards per order
- Split payments across cards

---

# Best Practices

- Keep payment logic centralized.
- Never hard-code discount rules.
- Validate every payment source before automation.
- Make savings calculations transparent.
- Log every financial decision.

---

# Next Document

➡️ **10_Invoice_Module.md**