# Wipe Metro transform cache and restart web-dev (fixes stale bundles like old TS in the browser).
# npm packages in web_dev_node_modules are NOT removed.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "Recreating web-dev with METRO_CLEAR=1 (one slow bundle, then cache repopulates)..." -ForegroundColor Cyan
$env:METRO_CLEAR = "1"
docker compose -f docker-compose.dev.yml --env-file ..\.env up -d --force-recreate web-dev
Remove-Item Env:\METRO_CLEAR -ErrorAction SilentlyContinue

Write-Host "When web-dev is healthy, hard-refresh http://localhost:8088 (Ctrl+Shift+R)." -ForegroundColor Green