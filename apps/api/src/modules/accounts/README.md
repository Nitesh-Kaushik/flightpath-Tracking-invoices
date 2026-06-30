# Accounts Module

Flipkart account management: CRUD, CSV import/export, batch login (max 30 per page).

- UI: `apps/web/src/app/workspace/accounts/page.tsx`
- Login automation: `packages/automation/src/flipkart-account-login.ts` (isolated temp Chrome profile per account)
- Import template: `GET /api/accounts/import-template`
- Batch login: `POST /api/accounts/login` with `{ accountIds: string[] }` (max 30)

Mounted at `/api/accounts`.
