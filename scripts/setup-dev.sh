#!/usr/bin/env bash
# Flipkart Automation Suite — macOS/Linux dev setup
# Usage: ./scripts/setup-dev.sh

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Flipkart suite dev setup"

if ! command -v node >/dev/null 2>&1; then
  echo "Install Node 20 (nvm recommended) then re-run."
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Install Docker then re-run."
  exit 1
fi

echo "==> npm ci"
npm ci

./scripts/install-git-hooks.sh

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

echo "==> Starting Postgres + Redis"
docker compose up -d postgres redis

echo "==> Waiting for Postgres..."
sleep 5

echo "==> Database push + seed"
npm run db:push
npm run db:seed

echo ""
echo "Setup complete."
echo "Terminal 1: npm run dev -w @flipkart/api -- --worker"
echo "Terminal 2: npm run dev -w @flipkart/web"
echo "Open http://localhost:3000 - admin@flipkart-suite.local / Admin@12345"
