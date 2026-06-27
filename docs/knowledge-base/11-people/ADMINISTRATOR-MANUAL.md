# Administrator Manual

## Role: Super Admin

Full platform access including members, tenants, SMS APK, and all workspace data.

## Initial access

- URL: https://flipkart.flightpath.co.in
- Default email: `admin@flipkart-suite.local`
- Password: set in VPS `.env` as `FLIPKART_ADMIN_PASSWORD` or changed via Account Settings

## Essential tasks

### Change your login

1. Go to **Account Settings** (sidebar or header)
2. Enter current password + new email/password
3. Save — use new credentials next login

### Create a member

1. **Management → Members → Add**
2. Set email, password, role (Member or Admin)
3. Toggle module permissions for members
4. Member sees only their own records

### Manage tenants (super-admin)

1. **Management → Tenants**
2. Create name + code (lowercase, e.g. `acme-corp`)
3. Cannot delete tenant with assigned users

### Set order concurrency

1. Dashboard or Settings — concurrency control
2. Range 1–10; restart API for worker to pick up (VPS: container restart)

### Deploy updates

From dev machine: `powershell -File scripts\deploy-to-vps.ps1`

### Emergency password reset

On VPS `.env`: set `SEED_ADMIN_FORCE_SYNC=true`, restart `flipkart-api` once, then set back to `false`.

## Security responsibilities

- Rotate `JWT_SECRET` if breach suspected
- Never share `ENCRYPTION_KEY`
- Disable members via toggle instead of deleting when possible

## Support escalation

See [Operations Runbook](../08-devops/OPERATIONS-RUNBOOK.md)
