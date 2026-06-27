# Flipkart Automation Suite - Windows dev setup
# Usage: powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Require-LastExitCode {
  param([string]$Step)
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] $Step failed (exit $LASTEXITCODE)." -ForegroundColor Red
    exit $LASTEXITCODE
  }
}

Write-Host "==> Flipkart suite dev setup (Windows)" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Install Node 20 LTS from https://nodejs.org/ then re-run." -ForegroundColor Red
  exit 1
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Install Docker Desktop from https://www.docker.com/products/docker-desktop/" -ForegroundColor Red
  exit 1
}

docker info 2>&1 | Out-Null
Require-LastExitCode "Docker check"

$nodeMajor = (node -v) -replace 'v(\d+)\..*', '$1'
if ([int]$nodeMajor -lt 20) {
  Write-Host "Node 20+ required (found $(node -v)). Install Node 20 LTS." -ForegroundColor Red
  exit 1
}

Write-Host "==> npm ci"
npm ci
Require-LastExitCode "npm ci"

npm run hooks:install
Require-LastExitCode "hooks:install"

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Created .env from .env.example - edit if needed." -ForegroundColor Green
}

Write-Host "==> Starting Postgres + Redis"
docker compose up -d postgres redis
Require-LastExitCode "docker compose"

Write-Host "==> Waiting for Postgres..."
Start-Sleep -Seconds 5

Write-Host "==> Database push + seed"
npm run db:push
Require-LastExitCode "db:push"
npm run db:seed
Require-LastExitCode "db:seed"

Write-Host ""
Write-Host "Setup complete." -ForegroundColor Green
Write-Host "Terminal 1: npm run dev -w @flipkart/api -- --worker"
Write-Host "Terminal 2: npm run dev -w @flipkart/web"
Write-Host "Open http://localhost:3000 - admin@flipkart-suite.local / Admin@12345"
