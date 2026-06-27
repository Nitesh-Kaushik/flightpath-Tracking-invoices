# Module Index

Each module document follows the standard template: business purpose, technical overview, diagrams, APIs, files, security, testing, troubleshooting.

| Module | Doc | API prefix | Permission key |
|--------|-----|------------|----------------|
| Auth & RBAC | [auth-rbac.md](auth-rbac.md) | `/api/auth` | — |
| Members | [members.md](members.md) | `/api/members` | `members` |
| Flipkart Accounts | [accounts.md](accounts.md) | `/api/accounts` | `flipkartAccounts` |
| Coupons & SuperCoins | [coupons-supercoins.md](coupons-supercoins.md) | `/api/coupons` | `couponsSuperCoins` |
| Checkout & Orders | [checkout-order-runs.md](checkout-order-runs.md) | `/api/order-runs` | `checkout` / `processingOrders` |
| Cards & Gift Cards | [payments.md](payments.md) | `/api/cards`, `/api/gift-cards` | `cards`, `giftCards` |
| Tracking | [tracking.md](tracking.md) | `/api/tracking` | `tracking` |
| Invoices | [invoices.md](invoices.md) | `/api/invoices` | `invoices`, `invoiceOrders` |
| Inventory | [inventory.md](inventory.md) | `/api/inventory` | `inventory` |
| Tenants | [tenants.md](tenants.md) | `/api/tenants` | `tenants` |
| OTP & SMS (Flipkart) | [otp-sms.md](otp-sms.md) | `/api/webhook`, `/api/otp-*` | `smsApk` |
| OTP Platform Server | [otp-platform-server.md](otp-platform-server.md) | `/v1/otp`, `/api/auth` | — (separate repo) |
| Settings | [settings-notifications.md](settings-notifications.md) | `/api/settings` | JWT |

## Standard module template

Every `05-modules/*.md` includes:

1. Business Purpose  
2. Functional Overview  
3. Technical Overview  
4. Architecture Diagram  
5. Database Tables Used  
6. APIs Used  
7. Folder Structure  
8. File Responsibilities  
9. Class / Function Reference  
10. Business Rules  
11. Security Considerations  
12. Performance Considerations  
13. Logging & Monitoring  
14. Failure Scenarios & Troubleshooting  
15. Testing Strategy  
16. Future Enhancements  

## Cross-module dependencies

```mermaid
flowchart LR
    Accounts --> Coupons
    Accounts --> Checkout
    Cards --> Checkout
    GiftCards --> Checkout
    Checkout --> Processing
    Checkout --> OTP
    Processing --> Tracking
    Checkout --> Invoices
```
