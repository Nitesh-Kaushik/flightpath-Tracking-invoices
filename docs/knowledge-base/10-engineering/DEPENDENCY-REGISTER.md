# Dependency Register

## Runtime — API (`apps/api`)

| Package | Version | Purpose |
|---------|---------|---------|
| express | ^5 | HTTP server |
| bullmq | ^5 | Job queue |
| ioredis | ^5 | Redis client |
| socket.io | ^4 | Real-time |
| zod | ^3 | Validation |
| bcryptjs | ^2 | Password hash |
| jsonwebtoken | ^9 | JWT |
| pino-http | ^10 | Logging |
| multer | ^1 | File upload |

## Runtime — Web (`apps/web`)

| Package | Version | Purpose |
|---------|---------|---------|
| next | 15.5.x | Framework |
| react | 19 | UI |
| socket.io-client | ^4 | Live updates |
| papaparse | ^5 | CSV parse |
| xlsx | ^0.18 | Excel |

## Runtime — Automation

| Package | Purpose |
|---------|---------|
| playwright | Browser automation |
| playwright-extra | Stealth plugins |
| pdf-parse | Invoice PDF |

## Runtime — Database

| Package | Purpose |
|---------|---------|
| @prisma/client | ORM |
| prisma | CLI |

## Infrastructure

| Service | Version |
|---------|---------|
| PostgreSQL | 17 |
| Redis | 7 |
| Node.js | 20 (bookworm) |

## External services

| Service | URL | Purpose |
|---------|-----|---------|
| Flipkart | flipkart.com | Automation target |
| OTP Platform | otp.flightpath.co.in | OTP key management |
| GitHub | FlightPath-Infogain/flipkart-automation-suite | Source control |

## Update policy

- Patch updates: monthly review
- Major Playwright/Next upgrades: test checkout E2E before deploy
- Run `npm audit fix` cautiously — verify build
