# Deployment Guide

## Prerequisites

- SSH host `flightpath-vps` configured in `~/.ssh/config`
- Docker running on VPS
- `/opt/platform` stack deployed (postgres, redis, nginx)

## Standard deploy (from Windows dev machine)

```powershell
cd C:\Users\virrd\OneDrive\Desktop\Programs\flipkart-automation-suite
powershell -File scripts\deploy-to-vps.ps1
```

### What the script does

1. `tar` package: apps, packages, Dockerfiles, package.json, docs (excludes node_modules, .git)
2. `scp` to VPS `/tmp/flipkart-deploy.tgz`
3. Extract to `/opt/platform/projects/flipkart-automation-suite`
4. `docker compose build flipkart-api flipkart-web && up -d`

## Database migration on deploy

VPS compose starts API with:
```
npm run db:push && npm run db:seed && npm run dev ... --worker
```

Schema sync runs automatically on container start.

## Post-deploy verification

```bash
ssh flightpath-vps "curl -sf http://127.0.0.1:4000/health"
ssh flightpath-vps "curl -sf -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/login"
```

Or run `scripts/vps-test-login.py` locally.

## Rollback

1. Keep previous tar on VPS `/tmp` if needed
2. Re-extract previous known-good tarball
3. Rebuild containers

No blue-green — manual rollback via tar version.

## Do NOT

- `git pull` on VPS (HTTPS auth broken — use tar deploy)
- Set `SEED_ADMIN_FORCE_SYNC=true` unless intentionally resetting admin password

## Release checklist

See [RELEASE-MANAGEMENT.md](../10-engineering/RELEASE-MANAGEMENT.md)
