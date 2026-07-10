# Full clean restart: stop stale services, rebuild, start API+worker+web.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\restart-local.ps1

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Stop-Port($port) {
    $pids = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $pids) {
        if ($procId -and $procId -ne 0) {
            Write-Host "Stopping port $port (PID $procId)..." -ForegroundColor Yellow
            Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        }
    }
}

function Run-Step($label, [scriptblock]$Block) {
    Write-Host "==> $label" -ForegroundColor Cyan
    & $Block
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
        throw "$label failed (exit $LASTEXITCODE)"
    }
}

Write-Host '==> Stopping old web (:3000) and API (:4000)...' -ForegroundColor Cyan
Stop-Port 3000
Stop-Port 4000
Start-Sleep -Seconds 2

if (Test-Path 'apps\web\.next') {
    Write-Host '==> Cleaning stale Next.js cache (.next)...' -ForegroundColor Cyan
    Remove-Item -Recurse -Force 'apps\web\.next'
}

Write-Host '==> Ensuring Memurai (Redis) is running...' -ForegroundColor Cyan
$memurai = Get-Service Memurai -ErrorAction SilentlyContinue
if ($memurai -and $memurai.Status -ne 'Running') {
    Start-Service Memurai
}

$env:DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/flipkart_suite'

Run-Step 'Database build + schema sync' {
    cmd /c "npm.cmd run build -w @flipkart/database"
}
Run-Step 'Automation build' {
    cmd /c "npm.cmd run build -w @flipkart/automation"
}
Run-Step 'API build' {
    cmd /c "npm.cmd run build -w @flipkart/api"
}
Run-Step 'Playwright Chromium install' {
    cmd /c "npx.cmd playwright install chromium"
}

Write-Host '==> Starting API + Worker on :4000...' -ForegroundColor Green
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
`$env:DEMO_AT_PRODUCT_PAGE='false'
npm run dev -w @flipkart/api -- --worker
"@
Start-Process powershell -ArgumentList '-NoExit', '-Command', $apiCmd
Start-Sleep -Seconds 8

Write-Host '==> Starting Web on :3000...' -ForegroundColor Green
$webCmd = "Set-Location '$Root'; npm run dev -w @flipkart/web"
Start-Process powershell -ArgumentList '-NoExit', '-Command', $webCmd
Start-Sleep -Seconds 12

Write-Host '==> Verifying services...' -ForegroundColor Cyan
$health = try {
    (Invoke-WebRequest -Uri 'http://localhost:4000/health' -UseBasicParsing -TimeoutSec 15).StatusCode
} catch { 'FAIL' }
$web = try {
    (Invoke-WebRequest -Uri 'http://localhost:3000/login' -UseBasicParsing -TimeoutSec 30).StatusCode
} catch { 'FAIL' }

Write-Host "    API /health  -> $health" -ForegroundColor $(if ($health -eq 200) { 'Green' } else { 'Red' })
Write-Host "    Web /login   -> $web" -ForegroundColor $(if ($web -eq 200) { 'Green' } else { 'Red' })

Write-Host ''
Write-Host 'Ready. Processing Orders -> Run top order.' -ForegroundColor Yellow
Write-Host 'Login: admin@flipkart-suite.local / Admin@12345' -ForegroundColor Yellow
Write-Host 'After OTP, bot completes: address -> offers -> payment -> place order.' -ForegroundColor Yellow
Start-Process 'http://localhost:3000/workspace/processing'
