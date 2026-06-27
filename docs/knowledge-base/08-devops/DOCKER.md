# Docker Guide

## Local development (`docker-compose.yml` in app repo)

```bash
docker compose up -d
```

Services: postgres, redis, api (push+seed+dev+worker), web

API command chain:
```
npm run db:push && npm run db:seed && npm run dev -w @flipkart/api -- --worker
```

## Dockerfiles

### Dockerfile.api
- Base: node:20-bookworm
- Builds: database → automation → api
- CMD: `node dist/index.js` (production image)
- VPS overrides CMD via compose to include worker

### Dockerfile.web
- Build arg `API_URL` baked into Next.js
- CMD: `npm run start`

## VPS compose (platform)

Build context: `./projects/flipkart-automation-suite`

**Critical:** `API_URL=http://flipkart-api:4000` for server-side rewrites

## Common commands

```bash
# Rebuild after code change on VPS
cd /opt/platform
docker compose build flipkart-api flipkart-web
docker compose up -d flipkart-api flipkart-web

# Logs
docker logs -f flipkart-api

# Shell into API container
docker exec -it flipkart-api sh

# Manual db push inside container
docker exec flipkart-api sh -c "cd /app && npm run db:push"
```

## Volumes

| Volume | Data |
|--------|------|
| postgres/data | All application data |
| redis/data | Queue persistence (AOF) |

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Web 502 | Check flipkart-web container up |
| API crash loop | Check db push errors in logs |
| Playwright missing deps | Use bookworm image; install chrome deps if needed |
