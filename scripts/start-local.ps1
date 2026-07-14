# Start local Flipkart Automation Suite (Windows)
# Usage: powershell -ExecutionPolicy Bypass -File scripts\start-local.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "==> Building automation package..." -ForegroundColor Cyan
npm run build -w @flipkart/automation
if ($LASTEXITCODE -ne 0) { throw "Automation build failed" }

Write-Host "==> Starting Memurai (Redis 7+)..." -ForegroundColor Cyan
$legacyRedis = Get-Service Redis -ErrorAction SilentlyContinue
if ($legacyRedis -and $legacyRedis.Status -eq "Running") {
  Write-Host "Stopping legacy Redis 3 (conflicts with Memurai on :6379)..." -ForegroundColor Yellow
  Stop-Service Redis -Force -ErrorAction SilentlyContinue
}
$memurai = Get-Service Memurai -ErrorAction SilentlyContinue
if ($memurai -and $memurai.Status -ne "Running") {
  try {
    Start-Service Memurai -ErrorAction Stop
  } catch {
    Write-Host "Memurai could not start (needs Admin PowerShell) - continuing without Redis queue." -ForegroundColor Yellow
  }
}

function Test-Port($port) {
  (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count -gt 0
}

Write-Host "==> Starting PostgreSQL on :5432..." -ForegroundColor Cyan
if (-not (Test-Port 5432)) {
  $pgService = Get-Service postgresql-x64-17 -ErrorAction SilentlyContinue
  if ($pgService -and $pgService.Status -ne "Running") {
    try {
      Start-Service postgresql-x64-17 -ErrorAction Stop
      Write-Host "PostgreSQL service started." -ForegroundColor Green
    } catch {
      Write-Host "PostgreSQL service needs Admin - trying pg_ctl..." -ForegroundColor Yellow
      $pgCtl = "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe"
      $pgData = "C:\Program Files\PostgreSQL\17\data"
      if (Test-Path $pgCtl) {
        & $pgCtl start -D $pgData -w -t 30 | Out-Null
      }
    }
  }
  Start-Sleep -Seconds 2
  if (-not (Test-Port 5432)) {
    Write-Host "PostgreSQL is not running - login/API will fail until DB is up." -ForegroundColor Red
  }
} else {
  Write-Host "PostgreSQL already running on :5432" -ForegroundColor Green
}

if (-not (Test-Port 4000)) {
  Write-Host "==> Starting API + Worker on :4000..." -ForegroundColor Cyan
  $apiCmd = @"
Set-Location '$Root'
`$env:DATABASE_URL='postgresql://postgres:postgres@localhost:5432/flipkart_suite'
`$env:REDIS_URL='redis://127.0.0.1:6379'
`$env:PORT='4000'
`$env:JWT_SECRET='change-me-in-production'
`$env:ENCRYPTION_KEY='0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
`$env:OTP_WEBHOOK_SECRET='apk-shared-secret-change-me'
`$env:SOCKET_CORS_ORIGIN='http://localhost:3000'
`$env:HEADLESS='false'
`$env:LOGIN_EXECUTION='server'
`$env:DEMO_AT_PRODUCT_PAGE='false'
npm run dev -w @flipkart/api -- --worker
"@
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $apiCmd
  Start-Sleep -Seconds 5
} else {
  Write-Host "API already running on :4000" -ForegroundColor Green
}

if (-not (Test-Port 3000)) {
  Write-Host "==> Starting Web on :3000..." -ForegroundColor Cyan
  $webCmd = "Set-Location '$Root'; npm run dev -w @flipkart/web"
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $webCmd
  Start-Sleep -Seconds 8
} else {
  Write-Host "Web already running on :3000" -ForegroundColor Green
}

Write-Host "==> Opening dashboard..." -ForegroundColor Cyan
Start-Process "http://localhost:3000/login"
Write-Host ""
Write-Host "Login: admin@flipkart-suite.local / Admin@12345" -ForegroundColor Yellow
