# syntax=docker/dockerfile:1.7
# Production-like snapshot: expo export + nginx.
#
# Prerequisites: frontend/.env from .env.example (EXPO_PUBLIC_* baked at build time).
# Backend API must be reachable for nginx /api proxy (default host.docker.internal:8000).
#
# Build/run:
#   cd frontend/deploy && docker compose --env-file ../.env up -d --build web
# Day-to-day UI (no rebuild per save): docker-compose.dev.yml + ../.env

FROM node:22-alpine AS build
WORKDIR /app

# 1) Dependencies: this layer is reused unless package.json / lock change.
#    (No EXPO_PUBLIC_* env before this point — env changes would bust the cache.)
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm install --no-audit --no-fund --prefer-offline

# 2) Build-time public config (changing these only re-runs the export step).
ARG EXPO_PUBLIC_API_URL=/api/v1
ARG EXPO_PUBLIC_USE_MOCK_AUTH=false
ARG EXPO_PUBLIC_OTP_ENABLED=false
ARG EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
ARG EXPO_PUBLIC_GOOGLE_WEB_REDIRECT_URI=
ARG EXPO_PUBLIC_GOOGLE_JS_ORIGINS=
ARG EXPO_PUBLIC_APP_WEB_ORIGIN=
ARG EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
ARG EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL \
    EXPO_PUBLIC_USE_MOCK_AUTH=$EXPO_PUBLIC_USE_MOCK_AUTH \
    EXPO_PUBLIC_OTP_ENABLED=$EXPO_PUBLIC_OTP_ENABLED \
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=$EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID \
    EXPO_PUBLIC_GOOGLE_WEB_REDIRECT_URI=$EXPO_PUBLIC_GOOGLE_WEB_REDIRECT_URI \
    EXPO_PUBLIC_GOOGLE_JS_ORIGINS=$EXPO_PUBLIC_GOOGLE_JS_ORIGINS \
    EXPO_PUBLIC_APP_WEB_ORIGIN=$EXPO_PUBLIC_APP_WEB_ORIGIN \
    EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=$EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID \
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=$EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID

# 3) Source + export. Cap workers/heap so a 4 GB Docker VM does not swap.
COPY . .
ENV CI=1 \
    EXPO_NO_TELEMETRY=1 \
    METRO_CACHE_DIR=/metro-cache \
    NODE_OPTIONS=--max-old-space-size=2048
RUN --mount=type=cache,target=/metro-cache \
    npx expo export --platform web --max-workers 2

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
