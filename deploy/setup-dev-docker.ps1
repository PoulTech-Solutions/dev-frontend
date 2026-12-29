# Local dev UI (Metro + nginx on :8088). Pair with backend Compose on :8000.
# Run from: frontend\deploy
#   .\setup-dev-docker.ps1
#   .\setup-dev-docker.ps1 -Up

param(
    [switch]$Up
)

$ErrorActionPreference = "Stop"
$Deploy = $PSScriptRoot
$FrontendRoot = Split-Path $Deploy -Parent
$EnvFile = Join-Path $FrontendRoot ".env"
$EnvExample = Join-Path $FrontendRoot ".env.example"

if (-not (Test-Path $EnvFile)) {
    Copy-Item $EnvExample $EnvFile
    Write-Host "Created frontend/.env from .env.example"
}

# Ensure Docker dev proxy vars exist (same-origin API via nginx).
$envText = Get-Content $EnvFile -Raw
if ($envText -notmatch '(?m)^EXPO_PUBLIC_WEB_API_URL=') {
    Add-Content $EnvFile "`n# Docker Metro (:8088) — nginx proxies /api to host.docker.internal:8000`nEXPO_PUBLIC_WEB_API_URL=/api/v1`nFRONTEND_HOST_PORT=8088`n"
    Write-Host "Appended EXPO_PUBLIC_WEB_API_URL=/api/v1 for Docker dev."
}

Push-Location $Deploy
try {
    docker compose -f docker-compose.dev.yml --env-file $EnvFile config | Out-Null
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host ""
    Write-Host "Prerequisites:" -ForegroundColor Cyan
    Write-Host "  Backend API on http://localhost:8000 (see dev-poultech-management/backend/setup-dev-docker.ps1)"
    Write-Host ""
    Write-Host "Start frontend dev stack:" -ForegroundColor Cyan
    Write-Host "  docker compose -f docker-compose.dev.yml --env-file ..\.env up -d"
    Write-Host "  Open http://localhost:8088  (hard refresh if UI looks stale)"
    Write-Host ""
    Write-Host "After git pull or stale bundle:" -ForegroundColor Cyan
    Write-Host "  .\refresh-frontend-dev.ps1   or   .\clear-metro-cache.ps1"
    Write-Host ""
    Write-Host "OTP: EXPO_PUBLIC_OTP_ENABLED=false (password-only auth with backend OTP_ENABLED=false)."

    if ($Up) {
        Write-Host "Starting web-dev + web-proxy..." -ForegroundColor Yellow
        docker compose -f docker-compose.dev.yml --env-file $EnvFile up -d
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        Write-Host "Tip: first Metro bundle may take a few minutes — watch: docker compose -f docker-compose.dev.yml logs -f web-dev"
    }
} finally {
    Pop-Location
}