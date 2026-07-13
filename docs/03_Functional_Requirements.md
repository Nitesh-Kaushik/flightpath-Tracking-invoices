# Functional Requirements Document (FRD)

> Flipkart Automation Suite

Version: 1.0

Prepared For: FlightPath Infogain

---

# 1. Introduction

The Flipkart Automation Suite is an enterprise procurement automation platform that enables users to manage multiple Flipkart accounts, inventory, payment methods, coupons, gift cards, invoices, reporting, and automated order placement through Playwright.

The objective is to reduce manual effort, improve operational visibility, and support secure, scalable procurement workflows.

---

# 2. Scope

The system shall support:

- Multi-tenant architecture
- Multi-user environment
- Multiple Flipkart accounts
- Multiple payment methods
- Inventory management
- Bulk checkout
- Excel import/export
- Automated order placement
- Invoice OCR
- Order tracking
- Dashboard analytics
- Audit logging

---

# 3. User Roles

| Role | Description |
|-------|-------------|
| Super Admin | Full system access |
| Admin | Tenant administration |
| User | Daily operations |
| Warehouse | Delivery management |
| Finance | Cards, invoices and payments |
| Auditor | Read-only reporting |

---

# 4. Dashboard

### Functional Requirements

The dashboard shall display:

- Inventory Summary
- Orders in Progress
- Today's Deliveries
- Daily Purchase Amount
- Monthly Purchase Amount
- Wallet Balance
- Super Coins
- Active Coupons
- Active Gift Cards
- Active Flipkart Accounts
- Active Users
- Recent Activity
- Notifications

Dashboard widgets shall refresh automatically or on user request.

---

# 5. Tenant Management

The system shall allow:

- Create tenant
- Update tenant
- Disable tenant
- Activate tenant
- Assign users
- Assign Flipkart accounts
- Maintain separate data for each tenant

Data from one tenant shall never be visible to another tenant unless explicitly authorized.

---

# 6. User Management

The system shall allow administrators to:

- Create user
- Edit user
- Disable user
- Reset password
- Assign role
- Assign tenant
- Configure permissions

Users shall only access modules permitted by their assigned role.

---

# 7. Flipkart Accounts

The system shall allow:

- Add account
- Update account
- Disable account
- Login
- Logout
- Bulk login
- Multiple account selection

For each account, the system shall display:

- Mobile Number
- Email
- Wallet Balance
- Super Coins
- Gift Card Balance
- Last Login
- Session Status

The most recently logged-in account shall appear at the top of the list.

---

# 8. Inventory

The inventory module shall support:

- Add product
- Update product
- Delete product
- Search
- Filters
- Excel import
- Excel export
- Stock adjustment
- Inventory history

Each inventory item shall include:

- SKU
- Product Name
- Brand
- Quantity
- Cost
- Warehouse
- Status

---

# 9. Cards

The system shall support:

- Credit cards
- Debit cards
- Card import
- Card assignment
- Card activation/deactivation

Sensitive card information shall be encrypted and masked in the user interface.

---

# 10. Gift Cards

The system shall allow:

- Add gift card
- Import gift cards
- Update balance
- Check expiry
- Assign to Flipkart account

Gift cards shall be automatically selectable during checkout when enabled.

---

# 11. Coupons

The system shall allow:

- Add coupon
- Import coupons
- Enable/disable coupon
- Configure validity
- Configure minimum order amount

During checkout, the user may:

- Select a coupon manually
- Allow the system to select the best eligible coupon automatically

---

# 12. Wallet & Super Coins

The system shall synchronize:

- Wallet Balance
- Super Coin Balance
- Last Updated Timestamp

Users shall be able to trigger a manual refresh.

Historical balance snapshots shall be retained.

---

# 13. Checkout

The checkout module shall support:

- Single order
- Multiple orders
- Excel import
- Manual order creation

Each checkout record shall include:

- Tenant
- Flipkart Account
- Product
- Quantity
- Address
- Payment Mode
- Card
- Wallet Usage
- Gift Card Usage
- Coupon
- Super Coin Usage
- Notes
- Priority

---

# 14. Order Processing

The automation engine shall:

- Launch browser
- Authenticate user
- Search product
- Add to cart
- Apply coupon
- Apply gift card
- Apply wallet
- Apply super coins
- Complete payment
- Place order
- Capture order ID
- Save screenshots
- Record logs

Each automation attempt shall record start time, end time, status, and error details if applicable.

---

# 15. Order Tracking

Supported statuses:

- Pending
- Ready
- Processing
- Ordered
- Packed
- Shipped
- Out for Delivery
- Delivered
- Cancelled
- Returned
- Failed

Status changes shall be timestamped.

---

# 16. Warehouse

The system shall provide an "Out for Delivery" view containing:

- Order ID
- Customer
- Address
- Mobile Number
- Courier
- Tracking Number
- Delivery Date

The list shall support Excel export for warehouse operations.

---

# 17. Invoice Management

Users shall be able to:

- Upload PDF invoices
- Download invoices
- Search invoices
- Export invoice data

OCR shall extract:

- Invoice Number
- Invoice Date
- GST
- Product Details
- Quantity
- Tax
- Total Amount

---

# 18. Reports

The system shall provide:

- Daily Purchase Report
- Monthly Purchase Report
- User Report
- Tenant Report
- Inventory Report
- Finance Report
- Coupon Usage Report
- Wallet Usage Report
- Gift Card Usage Report

Reports shall support PDF and Excel export.

---

# 19. Notifications

The system shall notify users of:

- Order Success
- Order Failure
- Wallet Low Balance
- Coupon Expiry
- Gift Card Expiry
- Invoice Download Completed
- Automation Completed

---

# 20. Audit Logs

Every significant action shall be logged, including:

- User
- Tenant
- Module
- Action
- Timestamp
- Previous Value
- New Value

Audit logs shall be immutable.

---

# 21. Security

The platform shall implement:

- Role-Based Access Control (RBAC)
- Encrypted credential storage
- Session timeout
- Password policy
- Audit logging
- Tenant isolation
- Secure API authentication

---

# 22. Performance

The system should support:

- Thousands of orders per day
- Parallel automation workers
- Queue-based processing
- Bulk imports
- Fast dashboard loading

---

# 23. Future Functional Enhancements

Planned features include:

- Approval workflow
- AI coupon recommendation
- AI purchasing insights
- Mobile application
- ERP integration
- WhatsApp notifications
- Scheduler
- Queue monitoring
- Multi-warehouse support

---

# Acceptance Criteria

The solution shall be considered functionally complete when:

- All modules are operational.
- Automation successfully places orders.
- Reports are generated accurately.
- Dashboard reflects current operational data.
- Audit logs capture all critical actions.
- Security controls enforce role-based access.

---

# Next Document

➡️ **04_Module_Design.md**