# Operations Runbook

## Daily checks

```bash
ssh flightpath-vps "docker ps --format 'table {{.Names}}\t{{.Status}}' | grep -E 'flipkart|postgres|redis'"
curl -sf https://flipkart.flightpath.co.in/api/health
```

## Incident: Site down

1. Check nginx: `systemctl status nginx`
2. Check containers: `docker ps -a`
3. API logs: `docker logs --tail 100 flipkart-api`
4. Restart: `cd /opt/platform && docker compose up -d flipkart-api flipkart-web`

## Incident: Orders stuck in Queued

1. Verify Redis: `docker exec redis redis-cli -a $REDIS_PASSWORD ping`
2. Verify worker started: logs should show "Order worker started"
3. Check concurrency setting not 0
4. Retry run from UI or `POST /api/order-runs/:id/retry`

## Incident: OTP not arriving

1. Check APK heartbeat: `/api/settings/apk-status`
2. Verify webhook secret matches APK config
3. Use manual OTP: Processing → submit OTP
4. Check OTP platform connectivity from API container

## Incident: Database schema mismatch

```bash
docker exec flipkart-api sh -c "cd /app && npm run db:push"
docker compose restart flipkart-api
```

## Incident: High memory on API

- Playwright leaks: restart flipkart-api container
- Reduce concurrent_orders setting
- Long-term: separate worker container

## Deploy new version

See [DEPLOYMENT.md](DEPLOYMENT.md)

## Change admin password emergency

Set in UI `/settings/account` OR set `SEED_ADMIN_FORCE_SYNC=true` + update `FLIPKART_ADMIN_PASSWORD` in .env + restart API once, then set FORCE_SYNC back to false.

## Contacts

| Role | Action |
|------|--------|
| DevOps | VPS, docker, nginx |
| Backend | API/worker bugs |
| Operations | Flipkart account issues |
