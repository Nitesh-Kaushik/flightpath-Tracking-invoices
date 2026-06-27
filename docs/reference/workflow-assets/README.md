# Workflow reference assets (from AUTOMATION SCREENSHOTS)

**Source (your PC):** `C:\Users\virrd\Downloads\AUTOMATION SCREENSHOTS (2)\`  
**Copied to repo:** `flipkart-automation-suite/docs/reference/workflow-assets/`  
**Date ingested:** 2026-06-25

Use this folder as the **design + Excel/CSV reference** when building or verifying Flipkart Suite UI and imports.

---

## Contents

| Path | Count | Description |
|------|-------|-------------|
| `png/` | **97** | UI screenshots (original SaaS / Multitool Dashboard reference) |
| `data/Automation screenshots.pdf` | 1 | Combined PDF of screenshots (~16 MB) |
| `data/sample_accounts.csv` | 1 | Flipkart account import template |
| `data/flipkart-sample-coupons.csv` | 1 | Coupon import template |
| `data/cards_sample.xlsx` | 1 | Payment cards import template |
| `data/sample_gifts.xlsx` | 1 | Gift card import template |
| `data/FLIPKART SOFTWARE Workflow Documentation.docx` | 1 | Written workflow notes |

See [MANIFEST.md](./MANIFEST.md) for full PNG filename list.

---

## Screenshot themes (sampled)

Reference app branding in screenshots: **"SaaS Automation"** / **"Multitool Dashboard"**.  
Our project: **Flipkart Automation Suite** — same module layout, different name/theme.

| Screens (approx. time in filename) | Module in reference UI | Our route |
|-----------------------------------|------------------------|-----------|
| 131156 | Login | `/login` |
| 1312xx–1319xx | Dashboard, Members, Cards | `/`, `/management/*` |
| 133413+ | Invoice extraction (PDF upload, export Excel) | `/management/invoices`, `/workspace/invoice-orders` |
| 135508+ | Flipkart Checkout (product URL, qty, runs, price) | `/workspace/checkout` |
| 1356xx–1359xx | Accounts, Coupons, SuperCoins, Processing/Tracking | `/workspace/*` |
| 1537xx–1553xx | Additional workspace / order flows | `/workspace/*` |

---

## Data files vs project schema

### `sample_accounts.csv`
Columns: `email`, `domain_email`, `gmail`, `password`, `account_type`, `url`, `manual_otp`  
**Gap:** Reference file has no `mobile` / `otp_key` — use `docs/samples/sample_accounts.csv` for current schema.

### `flipkart-sample-coupons.csv`
Columns: `coupon`, `account` — **aligned** with `Coupon` model.

### `cards_sample.xlsx`
Columns: `bank`, `card_name`, `card_type`, `card_no`, `valid_thru`, `cvv`, `card_password`, `mobile_no`, `corp_id`, `employee_id` — **aligned** with `Card` model.

### `sample_gifts.xlsx`
Columns: `gift_card_no`, `password`  
**Note:** Our import expects `gift_card_password` (alias `password` supported in UI import mapper).

---

## Git note

Large binaries (`png/`, `*.pdf`) are listed in `.gitignore` to keep the repo small.  

```powershell
robocopy "C:\Users\virrd\Downloads\AUTOMATION SCREENSHOTS (2)\AUTOMATION SCREENSHOTS" `
  "flipkart-automation-suite\docs\reference\workflow-assets\png" *.png
```

---

## Related docs

- [FIELD_MAPPING_GAP_ANALYSIS.md](../../FIELD_MAPPING_GAP_ANALYSIS.md)
- [docs/samples/](../../samples/) — import templates used in app
