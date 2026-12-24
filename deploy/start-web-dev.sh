#!/bin/sh
# Used by docker-compose.dev.yml — do not pass --clear unless METRO_CLEAR=1.
set -e

METRO_CACHE="${METRO_CACHE_DIR:-/var/metro-cache}"
mkdir -p "$METRO_CACHE"

if [ ! -d node_modules/expo ]; then
  echo "[web-dev] npm install (empty node_modules volume — runs once until volume removed)"
  npm install
else
  echo "[web-dev] node_modules volume present — skipping npm install"
fi

node deploy/poll-touch.js &

CLEAR_FLAG=
case "${METRO_CLEAR}" in 1|true|TRUE|yes|YES) CLEAR_FLAG="--clear" ;; esac

if [ -n "$CLEAR_FLAG" ]; then
  echo "[web-dev] METRO_CLEAR=1 — Metro starts with --clear (slow first bundle; use only for stale UI)"
else
  echo "[web-dev] Metro file cache: $METRO_CACHE (fast restart; set METRO_CLEAR=1 to wipe)"
fi

exec npx expo start --web --host lan --port 8081 $CLEAR_FLAG