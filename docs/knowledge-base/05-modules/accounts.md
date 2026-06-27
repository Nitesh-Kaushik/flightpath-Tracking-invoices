# Module: Flipkart Accounts

## Business Purpose
Manage Flipkart buyer identities, OTP routing, proxies, and session state for automation.

## APIs
`GET/POST/PATCH/DELETE /api/accounts`, `/import`, `/export`, `/sync-otp-keys` — permission: `flipkartAccounts`

## Key files
- `apps/api/src/routes/accounts.ts`
- `apps/web/src/app/workspace/accounts/page.tsx`
- `packages/automation` — session restore in bots

## Database
`Account` — see [DATABASE-DICTIONARY](../03-database/DATABASE-DICTIONARY.md)

## Business rules
- Email unique; `passwordEnc` on save; API strips `password`/`passwordEnc`
- `sync-otp-keys` pulls from OTP platform when configured
- Members see only `ownerId = self`

## Security
AES account passwords; Playwright `storageState` is sensitive JSON

## Troubleshooting
| Issue | Fix |
|-------|-----|
| OTP key missing | Run sync-otp-keys |
| Login fails in bot | Refresh storageState via successful login scrape |

## Testing
Import sample CSV from `docs/samples/sample_accounts.csv`; verify export roundtrip
