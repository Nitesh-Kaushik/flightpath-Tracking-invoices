# Deploy flipkart-automation-suite to VPS (non-interactive)
# Usage: powershell -File scripts/deploy-to-vps.ps1

$ErrorActionPreference = "Stop"
$SshHost = "flightpath-vps"
$Remote = "/opt/platform"
$Root = Split-Path -Parent $PSScriptRoot
$Tar = Join-Path $env:TEMP "flipkart-deploy.tgz"

Write-Host "=== Packaging flipkart-automation-suite ==="
Push-Location $Root
tar -czf $Tar --exclude=node_modules --exclude=.git --exclude=.next `
  apps packages Dockerfile.api Dockerfile.web package.json package-lock.json docs
Pop-Location

Write-Host "=== Uploading to VPS ==="
scp -o BatchMode=yes $Tar "${SshHost}:/tmp/flipkart-deploy.tgz"

Write-Host "=== Rebuilding containers ==="
ssh -o BatchMode=yes $SshHost @"
cd $Remote/projects/flipkart-automation-suite
# Remove files deleted from git that tar extract would leave behind
rm -f apps/api/src/worker.ts
tar -xzf /tmp/flipkart-deploy.tgz && rm /tmp/flipkart-deploy.tgz
cd $Remote && docker compose build flipkart-api flipkart-web && docker compose up -d flipkart-api flipkart-web
sleep 5
echo '=== Health ==='
curl -sf http://127.0.0.1:4000/health || true
echo
curl -sf -o /dev/null -w 'web:%{http_code}\n' http://127.0.0.1:3000/login || true
"@

Write-Host "=== Deploy complete ==="
