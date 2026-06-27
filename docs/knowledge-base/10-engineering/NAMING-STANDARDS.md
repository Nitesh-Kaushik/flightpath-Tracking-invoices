# Naming Standards

## Repository & packages

| Item | Convention | Example |
|------|------------|---------|
| Monorepo | kebab-case | flipkart-automation-suite |
| npm scope | @flipkart/* | @flipkart/api |
| Workspace | apps/*, packages/* | apps/web |

## Git branches

- Feature: `feature/short-description` or `phase-b-enterprise`
- Fix: `fix/login-session`
- Main integration: `main`

## Database (Prisma)

- Models: PascalCase singular (`OrderRun`, `TrackingEntry`)
- Fields: camelCase (`ownerId`, `flipkartOrderId`)
- Enums: PascalCase values (`ReturnRequested`)
- Maps: use `@map` for display strings with spaces

## API

- Routes: kebab-case plural (`/api/gift-cards`)
- Permission keys: camelCase (`flipkartAccounts`, `couponsSuperCoins`)

## Files

- Routes: `apps/api/src/routes/{resource}.ts`
- Pages: `apps/web/src/app/{area}/{resource}/page.tsx`
- Components: PascalCase files (`CrudTable.tsx`)

## Environment variables

- SCREAMING_SNAKE_CASE
- Prefix by domain: `SEED_ADMIN_*`, `OTP_PLATFORM_*`

## Queue names

- kebab-case: `order-runs`, `supercoin-refresh`
