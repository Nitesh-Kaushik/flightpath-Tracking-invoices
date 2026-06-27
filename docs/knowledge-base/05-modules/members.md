# Module: Members

## Business Purpose
Onboard operators with roles and fine-grained module permissions.

## APIs
`/api/members` — CRUD, permissions, toggle active; DELETE super-admin only

## Key files
- `apps/api/src/routes/members.ts`
- `apps/web/src/app/management/members/page.tsx`

## Business rules
- Admin cannot modify other admins (unless super-admin)
- Admin promotion applies fixed `ADMIN_MODULE_PERMISSIONS`
- Members get configurable `MemberPermission` flags

## Security
Password required on create; bcrypt stored

## Testing
Create member → login as member → verify module gating and data isolation
