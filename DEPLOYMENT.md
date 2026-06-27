# Deployment Guide — Flipkart Automation Suite

**Organization:** FlightPath-Infogain  
**Repository:** https://github.com/FlightPath-Infogain/flipkart-automation-suite  
**Production URL:** https://flipkart.flightpath.co.in

---

## 1. Download & clone

```powershell
git clone https://github.com/FlightPath-Infogain/flipkart-automation-suite.git
cd flipkart-automation-suite
```

---

## 2. Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 20+ |
| npm | 10+ |
| Docker Desktop | Latest (local full stack) |
| PostgreSQL | 16 (via Docker) |
| Redis | 7 (via Docker) |
| Git | Latest |

**Windows:** PowerShell 5.1+  
**SSH:** Host alias `flightpath-vps` for production deploy

---

## 3. Local setup (first time)

```powershell
# Install dependencies
npm install

# Copy environment files
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env
copy packages\database\.env.example packages\database\.env

# Start Postgres + Redis
docker compose up -d postgres redis

# Push schema + seed admin user
npm run db:push
npm run db:seed

# Start API + Web + Worker
npm run dev
```

| Service | URL |
|---------|-----|
| Dashboard | http://localhost:3000 |
| API | http://localhost:4000 |
| Default login | `admin@flipkart-suite.local` / `Admin@12345` |

---

## 4. Environment variables

See `apps/api/.env.example` and `packages/database/.env.example`.

Key production values:

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | PostgreSQL connection |
| `REDIS_URL` | BullMQ job queue |
| `JWT_SECRET` | API auth tokens |
| `OTP_PLATFORM_URL` | SMS OTP server (`https://otp.flightpath.co.in`) |
| `WEBHOOK_SECRET` | OTP webhook validation |

---

## 5. Production deploy (VPS)

```powershell
powershell -File scripts\deploy-to-vps.ps1
```

**What happens:**
1. Packages source (excludes `node_modules`, `.git`)
2. Uploads tar to VPS `/tmp/flipkart-deploy.tgz`
3. Extracts to `/opt/platform/projects/flipkart-automation-suite`
4. Rebuilds Docker containers (`flipkart-api`, `flipkart-web`)

**Verify:**
```bash
ssh flightpath-vps "curl -sf http://127.0.0.1:4000/health"
ssh flightpath-vps "curl -sf -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/login"
```

Full details: `docs/knowledge-base/08-devops/DEPLOYMENT.md`

---

## 6. Update workflow (team)

```powershell
git pull origin main
npm install
npm run build
npm run docs:update   # if schema/routes changed
powershell -File scripts\deploy-to-vps.ps1
```

---

## 7. OTP integration

This suite connects to the SMS OTP platform:

```powershell
git clone https://github.com/FlightPath-Infogain/sms-otp-forwarder.git
```

Set `OTP_PLATFORM_URL` in API `.env` to your OTP server URL.

---

## 8. Troubleshooting

| Issue | Fix |
|-------|-----|
| DB connection refused | `docker compose up -d postgres` |
| Worker not processing | Check Redis: `docker compose ps redis` |
| OTP timeout | Verify OTP platform is running and APK is forwarding |
| Deploy fails SSH | Run `vps-platform/SETUP-SSH-KEY.bat` from programs-primary |

---

## 9. Related repos

| Repo | Purpose |
|------|---------|
| `FlightPath-Infogain/sms-otp-forwarder` | OTP capture platform |
| `FlightPath-Infogain/programs-primary` | VPS platform + deploy scripts |
| `FlightPath-Infogain/programs-workspace` | Master docs and team guides |
