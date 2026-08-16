#!/usr/bin/env bash
# ============================================================================
# GPMS — one-command startup
#   Starts:  MariaDB (127.0.0.1:3307) + Laravel API (:8000) + Vite UI (:5173)
#   Usage:   ./start.sh          (or: bash start.sh)
#   Idempotent: services already running are left untouched.
#   Logs:    /tmp/gpms-backend.log, /tmp/gpms-frontend.log
#   Stop:    ./stop.sh
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
LOG_DIR="${GPMS_LOG_DIR:-/tmp}"
DB_START="$HOME/.gpms-mysql/start.sh"

GREEN='\033[1;32m'; YELLOW='\033[1;33m'; RED='\033[1;31m'; NC='\033[0m'
log()  { printf "${GREEN}[gpms]${NC} %s\n" "$*"; }
warn() { printf "${YELLOW}[gpms]${NC} %s\n" "$*"; }
die()  { printf "${RED}[gpms]${NC} %s\n" "$*" >&2; exit 1; }

is_listening() { ss -tln 2>/dev/null | grep -q ":$1"; }

wait_for() { # port, label, attempts
  local port="$1" label="$2" attempts="$3" i
  for i in $(seq 1 "$attempts"); do
    is_listening "$port" && return 0
    sleep 1
  done
  return 1
}

# --- 1) Database ------------------------------------------------------------
if is_listening 3307; then
  warn "Database already running on 127.0.0.1:3307"
else
  log "Starting MariaDB (127.0.0.1:3307) ..."
  [ -x "$DB_START" ] || die "Missing DB start script: $DB_START"
  "$DB_START" || die "Failed to start MariaDB — see $HOME/.gpms-mysql/error.log"
fi

# --- 1b) Provision the database on first run ---------------------------------
# GPMS uses raw SQL files, not Laravel migrations. When the `users` table is
# missing, create the database and load schema.sql + seed.sql so a fresh
# machine gets the full role/permission matrix and demo accounts (including
# the Super Admin) automatically — no manual mysql imports needed.
DB_CLIENT="$(command -v mariadb || command -v mysql || true)"
DB_OPTS=(-h 127.0.0.1 -P 3307 -u root)
if [ -n "$DB_CLIENT" ] \
  && ! "$DB_CLIENT" "${DB_OPTS[@]}" -e "USE gpms; SHOW TABLES LIKE 'users';" 2>/dev/null | grep -q users; then
  log "Provisioning database 'gpms' (schema.sql + seed.sql) ..."
  "$DB_CLIENT" "${DB_OPTS[@]}" -e "CREATE DATABASE IF NOT EXISTS gpms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" \
    || die "Failed to create database 'gpms'"
  "$DB_CLIENT" "${DB_OPTS[@]}" gpms < "$ROOT/database/schema.sql" \
    || die "Failed to load schema.sql"
  "$DB_CLIENT" "${DB_OPTS[@]}" gpms < "$ROOT/database/seed.sql" \
    || die "Failed to load seed.sql"
  log "Database provisioned — superadmin / admin123, admin / admin123, teacher01 / 123456"
fi

# --- 2) Backend (Laravel API) ------------------------------------------------
if is_listening 8000; then
  warn "Backend already running on :8000"
else
  log "Starting Laravel API (127.0.0.1:8000) ..."
  cd "$BACKEND"
  setsid -f php artisan serve --host=127.0.0.1 --port=8000 > "$LOG_DIR/gpms-backend.log" 2>&1
  if ! wait_for 8000 "backend" 15; then
    die "Backend failed to start — see $LOG_DIR/gpms-backend.log"
  fi
fi

# --- 3) Frontend (Vite) ------------------------------------------------------
if is_listening 5173; then
  warn "Frontend already running on :5173"
else
  log "Starting Vite frontend (127.0.0.1:5173) ..."
  cd "$FRONTEND"
  setsid -f npm run dev > "$LOG_DIR/gpms-frontend.log" 2>&1
  if ! wait_for 5173 "frontend" 25; then
    die "Frontend failed to start — see $LOG_DIR/gpms-frontend.log"
  fi
fi

# --- Summary -----------------------------------------------------------------
printf '\n'
log "All services are up:"
printf '   • App:      \033[1mhttp://127.0.0.1:5173\033[0m  (superadmin / admin123, admin / admin123, teacher01 / 123456)\n'
printf '   • API:      http://127.0.0.1:8000\n'
printf '   • Database: 127.0.0.1:3307 (gpms, root, no password)\n'
printf '   • Logs:     %s/gpms-backend.log | %s/gpms-frontend.log\n' "$LOG_DIR" "$LOG_DIR"
printf '   • Stop all: %s/stop.sh\n' "$ROOT"
