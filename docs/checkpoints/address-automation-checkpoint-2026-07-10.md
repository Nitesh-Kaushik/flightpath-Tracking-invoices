# Address Automation Checkpoint — 10 Jul 2026

**Status:** Working through login → open add-address form → fill fields (name, phone, pincode, locality, address line).

Use this doc to restore or resume if future changes break the flow.

---

## What works (verified)

1. Processing Orders → **Run** starts Playwright (Chrome visible, `HEADLESS=false`)
2. Flipkart login + OTP (manual or Processing Orders OTP panel)
3. After login, bot opens add-address form via:
   - Direct URL: `/account/addresses/addaddress`
   - Fallback: `/account/addresses` → click **ADD A NEW ADDRESS** (`div.cv8zZS`)
4. Form fill using stable selectors (Playwright codegen style):
   - `input[name="name"]`
   - `input[name="phone"]`
   - `input[name="pincode"]`
   - `input[name="addressLine2"]` ← `run.locality` or `run.addressCity`
   - `textarea[name="addressLine1"]` ← `run.fullAddress`
5. Click **Save** (`getByRole('button', { name: 'Save' })`)

---

## Key files (do not delete)

| File | Role |
|------|------|
| `packages/automation/src/flipkart-checkout-bot.ts` | `addAddressFromCheckoutData`, `openAddAddressForm`, `clickAddNewAddressCta` |
| `apps/api/src/jobs/worker.ts` | Processing Orders: `login` → `addAddressFromCheckoutData` → stop |
| `apps/web/src/app/workspace/checkout/page.tsx` | Checkout form + product URL normalization |
| `apps/api/src/modules/order-runs/order-runs.validators.ts` | Order run API validation |
| `scripts/restart-local.ps1` | Full rebuild + restart API/worker/web |

---

## Core bot methods (flipkart-checkout-bot.ts)

- `POST_LOGIN_LANDING_URL` = `https://www.flipkart.com/account/addresses`
- `openAddAddressForm()` — direct URL first, then CTA click (6 retries)
- `clickAddNewAddressCta()` — `div.cv8zZS`, `getByText('ADD A NEW ADDRESS')`, native pointer events
- `addAddressFromCheckoutData(ctx)` — fill + Save

Worker flow (`apps/api/src/jobs/worker.ts`):

```text
bot.launch → bot.login → bot.addAddressFromCheckoutData → Success
```

---

## Checkout form mapping (OrderRun → Flipkart form)

| Checkout field | Flipkart field |
|----------------|----------------|
| `addressFullName` | Name |
| `addressMobile` | 10-digit mobile |
| `pinCode` | Pincode |
| `locality` | Locality (`addressLine2`) |
| `fullAddress` | Address Area and Street (`addressLine1`) |

**Important:** Put the full house + street text in **House / Building** (`fullAddress`), e.g. `Hno. 210 narela delhi 110040`. If only `210` is saved, Flipkart shows “Address details insufficient”.

---

## Local run (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\restart-local.ps1
```

Or:

```powershell
npm run -w @flipkart/automation build
npm run dev -w @flipkart/api -- --worker   # in one terminal
npm run dev -w @flipkart/web               # in another
```

Env (worker):

- `HEADLESS=false` — show Chrome
- `OTP_TIMEOUT_MS=300000` — optional OTP wait

---

## Restore this checkpoint from git

```powershell
git fetch --tags
git checkout checkpoint/address-automation-2026-07-10
# or create a branch from it:
git checkout -b resume-address-automation checkpoint/address-automation-2026-07-10
```

Then rebuild:

```powershell
npm run -w @flipkart/automation build
npm run -w @flipkart/api build
```

---

## Logs to confirm success

```text
[checkout-bot] Address form: opened via direct URL
[checkout-bot] Address flow: form open at ...
[checkout-bot] Address flow: clicking Save
[checkout-bot] Address flow: done
```

---

## Known next steps (not in this checkpoint)

- Full checkout after address (product page, buy now, payment) — currently worker stops after address save
- Flipkart validation if `fullAddress` is too short
- Re-enable `execute()` full pipeline when ready
