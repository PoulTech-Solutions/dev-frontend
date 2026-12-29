# Frontend Docker (local dev)

**Daily:** Metro + nginx — live reload at http://localhost:8088

| File | Use |
|------|-----|
| `docker-compose.dev.yml` | **Default** — `web-dev` (Metro) + `web-proxy` (nginx → API on host :8000) |
| `docker-compose.yml` | Static `expo export` snapshot only (rebuild after UI changes) |

## Quick start (Windows)

```powershell
# 1) Backend first (separate repo folder)
cd ..\..\dev-poultech-management\backend
.\setup-dev-docker.ps1
docker compose up -d postgres redis
docker compose --profile app up -d --build

# 2) Frontend
cd ..\..\frontend\deploy
.\setup-dev-docker.ps1 -Up
```

Copy `frontend/.env.example` → `.env` if missing. For Docker, `EXPO_PUBLIC_WEB_API_URL=/api/v1` lets the app call `/api/v1` on the same origin; nginx proxies to `host.docker.internal:8000`.

## Env flags (dev)

| Variable | Default | Meaning |
|----------|---------|---------|
| `EXPO_PUBLIC_OTP_ENABLED` | `false` | No email OTP steps in UI (match backend) |
| `EXPO_PUBLIC_USE_MOCK_AUTH` | `false` | Real API at localhost / proxied `/api/v1` |
| `FRONTEND_HOST_PORT` | `8088` | Host port for nginx |

## Helpers

- `setup-dev-docker.ps1` — `.env` bootstrap + compose validate; `-Up` starts stack
- `refresh-frontend-dev.ps1` — touch sources + restart Metro after git pull
- `clear-metro-cache.ps1` — wipe Metro volume when browser still serves old JS

Workspace runbook: `PoulTech/docs/LOCAL_DOCKER_RUNBOOK.md` (workspace root).