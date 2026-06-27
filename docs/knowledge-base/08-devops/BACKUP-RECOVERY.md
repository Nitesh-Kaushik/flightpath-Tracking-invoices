# Backup & Recovery Guide

## What to backup

| Asset | Location | Priority |
|-------|----------|----------|
| PostgreSQL data | `/opt/platform/postgres/data` | Critical |
| Redis AOF | `/opt/platform/redis/data` | Medium (queue can rebuild) |
| Platform .env | `/opt/platform/.env` | Critical (secrets) |
| nginx config | host `/etc/nginx` | High |

## Backup procedure

```bash
# On VPS — stop writes optional for consistency
docker exec postgres pg_dump -U postgres flipkart_suite > flipkart_suite_$(date +%F).sql

# Or volume snapshot
tar -czf postgres-data_$(date +%F).tar.gz -C /opt/platform/postgres data
```

**Frequency:** Daily automated cron recommended; retain 7–30 days.

## Restore procedure

```bash
# SQL restore
cat backup.sql | docker exec -i postgres psql -U postgres flipkart_suite

# Volume restore (requires downtime)
docker compose stop flipkart-api flipkart-web
# replace postgres/data
docker compose start postgres
docker compose up -d flipkart-api flipkart-web
```

## Recovery validation

- `/health` returns 200
- Login works
- Sample account row count matches expectation

## Secrets recovery

If `.env` lost: regenerate JWT_SECRET (invalidates all sessions), restore ENCRYPTION_KEY or encrypted card data is unrecoverable.
