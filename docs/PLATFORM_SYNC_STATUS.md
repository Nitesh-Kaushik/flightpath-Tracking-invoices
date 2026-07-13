# Platform Sync Status

**Last verified:** 2026-06-24  
**Flipkart commit:** `b1ff1ec`  
**OTP commit:** `ad602e5`

| **Local** | `main` @ `b1ff1ec` | `main` @ `ad602e5` |
| **GitHub** | `origin/main` @ `b1ff1ec` | `origin/main` @ `ad602e5` |
| **VPS** | `/opt/platform/projects/flipkart-automation-suite` @ `b763001` (functional; redeploy for `b1ff1ec`) | `/opt/platform/projects/sms-otp-forwarder` @ `ad602e5` |

---

## Production URLs

| URL | Purpose |
|-----|---------|
| https://flipkart.flightpath.co.in/login | Flipkart dashboard |
| https://api.flipkart.flightpath.co.in/health | Flipkart API |
| https://otp.flightpath.co.in/health | OTP API |
| https://otp.flightpath.co.in/admin.html | OTP admin panel |

---

## Feature checklist (docs + screenshots folder)

Reference: `C:\Users\virrd\Downloads\AUTOMATION SCREENSHOTS (2)` → copies in `docs/samples/`

| Feature | Status | Where |
|---------|--------|-------|
| Login (same-origin API, no CORS fail) | ✅ | `apps/web/src/lib/api-base.ts`, `next.config.js` |
| OTP admin unified login | ✅ | `apps/api/src/routes/auth.ts` |
| Accounts: mobile, otpKey, import CSV | ✅ | `workspace/accounts` |
| Account import snake_case types | ✅ | `apps/api/src/shared/utils/account-type.ts` (Gmail / Gmail Redirect / Domain Main / Rediff) |
| Sync OTP keys + mobile from OTP platform | ✅ | `POST /api/accounts/sync-otp-keys` |
| Coupons import | ✅ | `docs/samples/flipkart-sample-coupons.csv` |
| Cards / gift cards import | ✅ | `docs/samples/cards_sample.csv`, `sample_gifts.csv` |
| Tracking master Excel export | ✅ | `GET /api/tracking/export` |
| Fast tracking tab | ✅ | `GET /api/tracking/fast` |
| SMS OTP admin panel in Flipkart | ✅ | `workspace/sms-apk` |
| OTP platform proxy | ✅ | `/api/otp-platform/*` |
| Sample CSVs (all README files) | ✅ | `docs/samples/` (5 files) |
| Desktop EXE client | ✅ Phase 1 shell | `desktop-client/main.py` — full web UI in EXE; data on server; Member/Admin RBAC. Build: `team\BUILD-EXE.bat` |

---

## Login credentials

| App | Email | Password source |
|-----|-------|-----------------|
| Flipkart admin | `admin@flipkart-suite.local` | VPS `.env` → `FLIPKART_ADMIN_PASSWORD` |
| OTP admin (works on Flipkart login too) | `admin@otp-platform.local` | VPS `.env` → `OTP_ADMIN_PASSWORD` |
| Local dev (after seed) | same emails | `Admin@12345` |

---

## Deploy procedure (always sync all 3)

### 1. Local → GitHub

```powershell
cd flipkart-automation-suite
git add -A
git commit -m "Your message"
git push origin main
```

### 2. Local → VPS (recommended — git pull fails on VPS without PAT)

```powershell
cd flipkart-automation-suite
powershell -File scripts/deploy-to-vps.ps1
```

Or from `vps-platform`: run `DEPLOY-UPDATE.bat` → option **4** (upload + rebuild).

### 3. OTP-only update

```powershell
# vps-platform\DEPLOY-UPDATE.bat → option 1
ssh flightpath-vps "cd /opt/platform/projects/sms-otp-forwarder/server && npm install --omit=dev && pm2 restart otp-api"
```

### 4. Verify

```powershell
curl https://api.flipkart.flightpath.co.in/health
curl https://otp.flightpath.co.in/health
curl -o NUL -w "flipkart-login:%{http_code}" https://flipkart.flightpath.co.in/login
```

```bash
ssh flightpath-vps "docker ps --format '{{.Names}} {{.Status}}' | grep flipkart; pm2 list | grep otp"
```

---

## Environment variables (VPS)

| Variable | Example | Used by |
|----------|---------|---------|
| `DOMAIN` | `flightpath.co.in` | nginx, compose URLs |
| `FLIPKART_ADMIN_PASSWORD` | *(secret)* | seed + login |
| `OTP_ADMIN_PASSWORD` | *(secret)* | OTP + Flipkart OTP login |
| `OTP_PLATFORM_URL` | `https://otp.flightpath.co.in` | flipkart-api |
| `SOCKET_CORS_ORIGIN` | `https://flipkart.flightpath.co.in` | API CORS + sockets |
| `API_URL` (web container) | `http://flipkart-api:4000` | Next.js `/api` rewrite |

---

## Do not repeat past fixes

These were fixed — do not revert:

1. Browser API calls use **same-origin** `/api/*` (not cross-origin `api.flipkart…` for fetch).
2. `DOMAIN` must be **`flightpath.co.in`** (not `.com`).
3. `Dockerfile.web` bakes `API_URL=http://flipkart-api:4000` at build time.
4. VPS git HTTPS auth is broken — use **tar deploy script**, not `git pull` on VPS.

---

## Related docs

- [FIELD_MAPPING_GAP_ANALYSIS.md](FIELD_MAPPING_GAP_ANALYSIS.md)
- [ENTERPRISE_PLATFORM_BLUEPRINT.md](ENTERPRISE_PLATFORM_BLUEPRINT.md)
- [DESKTOP_CLIENT_EXE.md](DESKTOP_CLIENT_EXE.md)
