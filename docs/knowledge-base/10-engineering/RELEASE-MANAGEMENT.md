# Release Management

## Versioning

Semantic alignment with phases:
- Phase A: field parity + RBAC
- Phase B: enterprise backlog (inventory, tenants, SuperCoin worker)

Tag format: `v1.0.0-phase-b` or git commit SHA on `main`

## Release process

1. **Freeze** — all PRs merged to `main`
2. **Build** — `npm run build` on CI or locally
3. **Tag** — optional git tag
4. **Deploy** — `deploy-to-vps.ps1`
5. **Migrate** — automatic `db:push` on API container start
6. **Verify** — health, login, inventory page, sample checkout queue
7. **Announce** — notify operators of new features

## Rollback

Re-deploy previous tar artifact; DB rollback only if schema incompatible (rare with additive changes)

## Changelog

Maintain in PR descriptions; optional `CHANGELOG.md` at repo root for major releases

## Environment promotion

| Stage | Host |
|-------|------|
| Local | docker-compose |
| Production | flightpath-vps |

No staging VPS currently — test locally before deploy.
