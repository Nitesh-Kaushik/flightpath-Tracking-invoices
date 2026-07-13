# Flipkart Automation Suite

Production-ready monorepo for Flipkart e-commerce automation: admin dashboard, BullMQ workers, Playwright RPA, and Android SMS OTP companion.

## Quick Start

**Windows team (recommended):**

| Bat | Purpose |
|-----|---------|
| `team\INSTALL.bat` | First-time setup |
| `team\PULL-AND-RUN.bat` | Pull + Postgres/Redis + start app |
| `team\START-DB.bat` | Fix `localhost:5432` / `db:push` |
| `team\MERGE.bat` | Merge `main` into your branch |
| `team\PUSH.bat` | Build, commit, push, open PR |
| `team\BUILD-EXE.bat` / `RUN-EXE.bat` | Smoke test Local + VPS data loading |

See `team\README.txt` and [docs/TEAM_DEV_PLAYBOOK.md](docs/TEAM_DEV_PLAYBOOK.md).

```bash
# Prerequisites: Node 20+, Docker Desktop (Postgres+Redis), Playwright browsers
cp .env.example .env
npm ci
npm run db:generate
npm run db:push

# Terminal 1 — API + Worker
npm run dev -w @flipkart/api -- --worker

# Terminal 2 — Dashboard
npm run dev -w @flipkart/web
```

- Dashboard: http://localhost:3000
- API: http://localhost:4000
- OTP Webhook: `POST /api/webhook/otp`

## Engineering Knowledge Base

Full documentation for developers, DevOps, QA, and AI agents:

- **[docs/DEPENDENCY_AND_GIT_WORKFLOW.md](docs/DEPENDENCY_AND_GIT_WORKFLOW.md)** — package dependency graph + git feature-branch workflow
- **[docs/KICKOFF_MESSAGE.md](docs/KICKOFF_MESSAGE.md)** — copy-paste WhatsApp/Slack messages to onboard Vishal & Ritik
- **[docs/TEAM_ROSTER_AND_ASSIGNMENTS.md](docs/TEAM_ROSTER_AND_ASSIGNMENTS.md)** — named roster (Virender, Vishal, Ritik), sprint tasks, remote setup
- **[docs/TEAM_WORKFLOW.md](docs/TEAM_WORKFLOW.md)** — lead + 2 developers (automation vs platform, PRs, local testing)
- **[docs/knowledge-base/README.md](docs/knowledge-base/README.md)** · **[AGENTS.md](AGENTS.md)** (AI quick start)

```bash
npm run docs:update   # validate KB structure
```

## Team Work Plan (10-day sprint)

All sprint docs live in **`docs/`**:

| File | Purpose |
|------|---------|
| [`docs/TEAM_WORK_PLAN_10_DAYS.md`](docs/TEAM_WORK_PLAN_10_DAYS.md) | Full plan for Vishal, Member 1, Member 2 (diagrams + daily tasks) |

After cloning, open `docs/TEAM_WORK_PLAN_10_DAYS.md` — same path on GitHub and locally.

## Enterprise docs & CSV samples

| File | Purpose |
|------|---------|
| [`docs/ENTERPRISE_PLATFORM_BLUEPRINT.md`](docs/ENTERPRISE_PLATFORM_BLUEPRINT.md) | Full architecture, roadmap, deployment |
| [`docs/FIELD_MAPPING_GAP_ANALYSIS.md`](docs/FIELD_MAPPING_GAP_ANALYSIS.md) | Excel/CSV → database field parity |
| [`docs/samples/`](docs/samples/) | Import templates (`sample_accounts.csv`, coupons, etc.) |
| [`docs/PLATFORM_SYNC_STATUS.md`](docs/PLATFORM_SYNC_STATUS.md) | Local / GitHub / VPS alignment & health checklist |

## Unified OTP admin

- Login with **Flipkart admin** (`admin@flipkart-suite.local`) or **OTP admin** (`admin@otp-platform.local`)
- **Workspace → SMS OTP Platform** — users, OTP keys, link to full OTP admin
- Set `OTP_PLATFORM_URL`, `OTP_PLATFORM_ADMIN_EMAIL`, `OTP_PLATFORM_ADMIN_PASSWORD` in API `.env`
- **Accounts → Sync OTP keys** — pull `FP-…` keys from OTP platform by email match

## Project Structure

```
flipkart-automation-suite/
├── docs/                    # Team work plan + sprint artifacts
├── ARCHITECTURE.md          # Full system design
├── apps/
│   ├── api/                 # Express + BullMQ + Socket.io
│   └── web/                 # Next.js dashboard
├── packages/
│   ├── database/            # Prisma schema
│   └── automation/          # FlipkartCheckoutBot, OTP manager
└── android/sms-listener/    # Kotlin APK source
```

## CSV Import Field Mapping

| CSV File | Prisma Model | Key Fields |
|----------|--------------|------------|
| `sample_accounts.csv` | `Account` | email, domain_email, gmail, password, account_type, url, manual_otp |
| `cards_sample.csv` | `Card` | bank, card_name, card_no (encrypted), valid_thru, cvv, … |
| `sample_gifts.csv` | `GiftCard` | gift_card_no, gift_card_password (encrypted) |
| `flipkart-sample-coupons.csv` | `Coupon` | coupon, account (FK → Account.email) |
| `sample_orders.csv` | `OrderRun` | product_url, quantity, repeat_count, total_price, … |

## Default Login (after seed)

- Email: `admin@flipkart-suite.local`
- Password: `Admin@12345`

## Android APK

1. Open `android/sms-listener/` in Android Studio
2. Set API URL to your machine's LAN IP (e.g. `http://192.168.1.10:4000`)
3. Set Webhook Secret to match `OTP_WEBHOOK_SECRET` in `.env`
4. Login with dashboard credentials → Start SMS Listener
5. APK polls `/api/otp-sessions/pending` every 5s and POSTs OTP to `/api/webhook/otp`

## Key Automation Class

`packages/automation/src/flipkart-checkout-bot.ts` — `FlipkartCheckoutBot`

Handles: login + OTP wait, cart injection, price/delivery constraints, coupon/supercoin, COD/Card/GiftCard payment, captcha pause.

## OTP Webhook

```http
POST /api/webhook/otp
X-Webhook-Secret: <OTP_WEBHOOK_SECRET>
Content-Type: application/json

{
  "sessionId": "clx...",
  "otp": "123456",
  "deviceId": "android-device-id",
  "smsBody": "123456 is your OTP for Flipkart login"
}
```

Response: `{ "success": true, "message": "OTP injected — Playwright session resumed" }`

## License

Private — internal use only.
