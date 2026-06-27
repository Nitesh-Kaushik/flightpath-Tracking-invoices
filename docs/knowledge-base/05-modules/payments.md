# Module: Cards & Gift Cards (Payments)

## Business Purpose
Securely store corporate cards and gift cards for automated checkout payment steps.

## APIs
`/api/cards`, `/api/gift-cards` — encrypt on write, decrypt in worker only

## Key files
- `apps/api/src/routes/cards.ts`, `gift-cards.ts`
- `packages/automation/src/crypto.ts` — `decryptCard`, `decryptGiftCard`
- `flipkart-checkout-bot.ts` — `payCard`, `payGiftCard`

## Security
All PAN/CVV/password fields AES-256-GCM; never returned in API responses

## Business rules
Soft-delete pattern on some routes; import maps CSV columns per Phase A parity

## Testing
Roundtrip encrypt/decrypt unit tests; checkout integration with test card row
