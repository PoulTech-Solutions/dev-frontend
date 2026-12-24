# Pick up latest TS on disk inside web-dev (Windows bind mount + Metro).
# Use after agent edits, git pull, or when the browser still shows old UI.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
$touchFiles = @(
  "..\utils\billTransactions.ts",
  "..\app\(tabs)\(farm)\billing.tsx"
)
foreach ($rel in $touchFiles) {
  $path = Join-Path $PSScriptRoot $rel
  if (Test-Path $path) {
    (Get-Item $path).LastWriteTime = Get-Date
    Write-Host "Touched $rel"
  }
}

Write-Host "Restarting web-dev + web-proxy (Metro cache kept; npm volume unchanged)..." -ForegroundColor Cyan
docker compose -f docker-compose.dev.yml --env-file ..\.env restart web-dev web-proxy

Write-Host ""
Write-Host "When healthy: open http://localhost:8088 and hard-refresh (Ctrl+Shift+R)." -ForegroundColor Green
Write-Host "Still stale? Run .\clear-metro-cache.ps1" -ForegroundColor Yellow
Write-Host "Dev sync: $stamp"