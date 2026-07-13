# Deploy flipkart-automation-suite to VPS (non-interactive)
# Usage: powershell -File scripts/deploy-to-vps.ps1
#
# Deploys apps + packages + docs + team bats + desktop-client source.
# After rebuild, runs prisma db push inside flipkart-api so new enums (e.g. Rediff) apply.

$ErrorActionPreference = "Stop"
$SshHost = "flightpath-vps"
$Remote = "/opt/platform"
$Root = Split-Path -Parent $PSScriptRoot
$Tar = Join-Path $env:TEMP "flipkart-deploy.tgz"

Write-Host "=== Packaging flipkart-automation-suite ==="
Push-Location $Root
tar -czf $Tar --exclude=node_modules --exclude=.git --exclude=.next `
  --exclude=desktop-client/dist --exclude=desktop-client/build --exclude=team/dist `
  apps packages Dockerfile.api Dockerfile.web package.json package-lock.json docs `
  team desktop-client .githooks .env.example AGENTS.md CONTRIBUTING.md README.md
Pop-Location

Write-Host "=== Uploading to VPS ==="
scp -o BatchMode=yes $Tar "${SshHost}:/tmp/flipkart-deploy.tgz"

Write-Host "=== Rebuilding containers + db push ==="
ssh -o BatchMode=yes $SshHost @"
cd $Remote/projects/flipkart-automation-suite
# Remove files deleted from git that tar extract would leave behind
rm -f apps/api/src/worker.ts
tar -xzf /tmp/flipkart-deploy.tgz && rm /tmp/flipkart-deploy.tgz
cd $Remote && docker compose build flipkart-api flipkart-web && docker compose up -d flipkart-api flipkart-web
sleep 8
echo '=== Prisma db push (schema / enums) ==='
docker compose exec -T flipkart-api sh -c 'cd /app && npm run db:push -w @flipkart/database' || \
  echo 'WARN: db push via container failed — check container layout'
sleep 3
echo '=== Health ==='
curl -sf http://127.0.0.1:4000/health || true
echo
curl -sf -o /dev/null -w 'web:%{http_code}\n' http://127.0.0.1:3000/login || true
"@

Write-Host "=== Deploy complete ==="
