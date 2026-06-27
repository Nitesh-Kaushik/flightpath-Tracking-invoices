# Knowledge Base Maintenance

## Purpose

This KB must stay aligned with `main`. Treat documentation as code: stale docs are defects.

## Update triggers

| Event | Required updates |
|-------|------------------|
| New/changed API endpoint | `04-api/openapi.yaml`, module doc, sequence diagram if flow changes |
| Prisma schema change | `03-database/ER-DIAGRAM.md`, `DATABASE-DICTIONARY.md`, module docs |
| New env variable | `.env.example`, `08-devops/INFRASTRUCTURE.md`, `DEPLOYMENT.md` |
| RBAC/permission change | `05-modules/auth-rbac.md`, `members.md`, `AGENTS.md` |
| New automation class/method | `06-automation/AUTOMATION-PACKAGE.md` |
| Deploy process change | `08-devops/DEPLOYMENT.md`, `OPERATIONS-RUNBOOK.md` |
| Security-sensitive change | `09-security/SECURITY-HANDBOOK.md`, ADR |
| Breaking change | `10-engineering/RELEASE-MANAGEMENT.md`, ADR |

## PR checklist (copy into PR description)

```markdown
## Knowledge Base
- [ ] Module doc updated (if applicable)
- [ ] OpenAPI updated (if API changed)
- [ ] Database dictionary updated (if schema changed)
- [ ] ADR added (if architectural decision)
- [ ] Onboarding/runbook updated (if ops impact)
```

## Verification

```bash
npm run build                    # TypeScript truth
npx prisma validate              # Schema truth
# Manually diff openapi paths vs apps/api/src/routes/*
```

## Ownership

| Area | Primary doc owner |
|------|-------------------|
| API + modules | Backend lead |
| Frontend | Web lead |
| Automation | RPA lead |
| DevOps | Platform / SRE |
| Security | Security reviewer on sensitive PRs |

## AI agent instructions

After completing a feature, search `docs/knowledge-base` for the module name and update all sections affected. Never leave "TODO" in production-facing runbooks.
