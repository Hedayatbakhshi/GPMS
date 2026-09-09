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

# --- 1b) Provision the database on every start ---------------------------------
# Laravel migrations are the single source of truth for the schema. Every
# start runs pending migrations via `app:provision-db` (idempotent — no-op
# when up to date); on a truly fresh database (no users) the same command
# also loads database/seed.sql. Existing rows are never touched.
[ -f "$BACKEND/.env" ] \
  || die "backend/.env missing — run: cd backend && cp .env.example .env && php artisan key:generate"
[ -d "$BACKEND/vendor" ] \
  || die "backend/vendor missing — run: cd backend && composer install"
log "Provisioning database 'gpms' (migrations + conditional seed) ..."
( cd "$BACKEND" && php artisan app:provision-db ) \
  || die "Database provisioning failed — fix the errors printed above and re-run ./start.sh"
log "Database is up to date."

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
