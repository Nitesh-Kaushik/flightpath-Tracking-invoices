# Infrastructure Guide

## Production topology (VPS)

| Component | Container | Port (internal) |
|-----------|-----------|-----------------|
| PostgreSQL 17 | postgres | 5432 |
| Redis 7 | redis | 6379 |
| API + Worker | flipkart-api | 4000 |
| Web | flipkart-web | 3000 |
| nginx | host | 443 → 3000/4000 |

**Compose file:** `/opt/platform/docker-compose.yml` (vps-platform repo)

**App code:** `/opt/platform/projects/flipkart-automation-suite`

## Network

- All containers on `platform-net` bridge
- API/DB/Redis not exposed publicly — localhost bind on VPS
- Public access via nginx TLS

## Environment variables (production)

| Variable | Source | Purpose |
|----------|--------|---------|
| PG_PASSWORD | /opt/platform/.env | Postgres |
| REDIS_PASSWORD | .env | Redis auth |
| JWT_SECRET | .env | Access tokens |
| ENCRYPTION_KEY | .env | AES secrets |
| FLIPKART_ADMIN_PASSWORD | .env | Seed only (if FORCE_SYNC) |
| DOMAIN | .env | flightpath.co.in |
| OTP_* | .env | OTP platform integration |

See `.env.example` in app repo for full list.

## Resource requirements (minimum)

| Service | RAM | CPU |
|---------|-----|-----|
| postgres | 512MB | 1 |
| redis | 128MB | 1 |
| flipkart-api | 2GB+ | 2 (Playwright) |
| flipkart-web | 512MB | 1 |

## DNS

- `flipkart.flightpath.co.in` → VPS
- `otp.flightpath.co.in` → OTP platform

## Monitoring points

- `GET /health` on API
- Docker `docker ps`, `docker logs flipkart-api`
- Postgres: `pg_isready`
- Redis: `redis-cli ping`
- Disk: postgres volume `/opt/platform/postgres/data`
