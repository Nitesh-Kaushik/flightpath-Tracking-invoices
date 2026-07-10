# Open headed Playwright browser for manual step demos.
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts\playwright-demo.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\playwright-demo.ps1 -Url 'https://www.flipkart.com/...'
#   powershell -ExecutionPolicy Bypass -File scripts\playwright-demo.ps1 -Record -Url 'https://...'
param(
    [string]$Url = 'https://www.flipkart.com',
    [switch]$Record
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Url = $Url.Trim()
$env:HEADLESS = 'false'
$env:PWDEBUG = '1'

Write-Host '==> Building automation package...' -ForegroundColor Cyan
npm.cmd run build -w @flipkart/automation
if ($LASTEXITCODE -ne 0) {
    throw 'Automation build failed'
}

if ($Record) {
    $outDir = Join-Path $Root 'logs\playwright-recordings'
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    $outFile = Join-Path $outDir ('recorded-{0}.ts' -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    Write-Host '==> Playwright CODEGEN - clicks will be saved as TypeScript' -ForegroundColor Yellow
    Write-Host "    Output: $outFile" -ForegroundColor Gray
    & npx.cmd playwright codegen $Url --target typescript --output $outFile
    exit $LASTEXITCODE
}

Write-Host '==> DEMO MODE - browser and inspector will open' -ForegroundColor Green
Write-Host "    URL: $Url" -ForegroundColor Gray
Write-Host '    Logs: logs\playwright-demo\' -ForegroundColor Gray
& node 'packages/automation/dist/demo-browser.js' $Url
