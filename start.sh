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
# Local MariaDB state. Historically a hand-maintained $DB_DIR/start.sh and
# $DB_DIR/stop.sh drove the server; they are optional now — the scripts below
# create the data directory and start/stop mariadbd themselves.
DB_DIR="${GPMS_DB_DIR:-$HOME/.gpms-mysql}"
DB_START="$DB_DIR/start.sh"   # legacy helper, used only when it still exists
DB_PORT=3307
DB_NAME="${GPMS_DB_NAME:-gpms}"
DB_DATADIR="$DB_DIR/data"
DB_SOCKET="$DB_DIR/mysql.sock"
DB_PIDFILE="$DB_DIR/mysqld.pid"
DB_LOGFILE="$DB_DIR/error.log"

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

# Start a local MariaDB from $DB_DIR: initialise the data directory on first
# run, then launch mariadbd in the background and wait for the port. Returns
# non-zero when no server binary is installed, so the caller can explain.
bootstrap_db() {
  local daemon installer
  daemon=$(command -v mariadbd || command -v mysqld || true)
  [ -n "$daemon" ] || return 1

  mkdir -p "$DB_DIR"
  if [ ! -d "$DB_DATADIR/mysql" ]; then
    installer=$(command -v mariadb-install-db || command -v mysql_install_db || true)
    [ -n "$installer" ] || die "MariaDB is installed but neither mariadb-install-db nor mysql_install_db exists"
    log "Initialising a fresh MariaDB data directory ($DB_DATADIR) ..."
    "$installer" \
      --datadir="$DB_DATADIR" \
      --auth-root-authentication-method=normal \
      --skip-test-db >>"$DB_LOGFILE" 2>&1 \
      || die "Failed to initialise MariaDB — see $DB_LOGFILE"
  fi

  log "Starting MariaDB on 127.0.0.1:$DB_PORT ..."
  setsid -f "$daemon" \
    --datadir="$DB_DATADIR" \
    --port="$DB_PORT" \
    --bind-address=127.0.0.1 \
    --socket="$DB_SOCKET" \
    --pid-file="$DB_PIDFILE" \
    --log-error="$DB_LOGFILE" \
    >>"$DB_LOGFILE" 2>&1 || die "Failed to start MariaDB — see $DB_LOGFILE"

  wait_for "$DB_PORT" "MariaDB" 20 || die "MariaDB did not open port $DB_PORT — see $DB_LOGFILE"

  # The Laravel backend connects over TCP as root with an empty password (see
  # backend/.env); only the application database needs creating on first run.
  if command -v mariadb >/dev/null 2>&1; then
    mariadb --protocol=TCP -h127.0.0.1 -P"$DB_PORT" -uroot \
      -e "CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" \
      2>>"$DB_LOGFILE" || warn "Could not create database '$DB_NAME' — see $DB_LOGFILE"
  fi
}

# --- 1) Database ------------------------------------------------------------
if is_listening "$DB_PORT"; then
  warn "Database already running on 127.0.0.1:$DB_PORT"
elif [ -x "$DB_START" ]; then
  log "Starting MariaDB (127.0.0.1:$DB_PORT) via $DB_START ..."
  "$DB_START" || die "Failed to start MariaDB — see $DB_LOGFILE"
  wait_for "$DB_PORT" "MariaDB" 20 || die "MariaDB did not open port $DB_PORT — see $DB_LOGFILE"
else
  bootstrap_db || die "No local MariaDB server found (mariadbd/mysqld).\n" \
    "       Install it (Arch: sudo pacman -S mariadb) or run the Docker stack instead:\n" \
    "         cd docker && docker compose up --build"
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
  # Run PHP's built-in server directly (instead of `artisan serve`) so the
  # 10 MB upload limits are passed to the server process; artisan serve spawns
  # a child PHP process that ignores -d flags. post_max_size leaves room for
  # multipart form overhead above upload_max_filesize.
  (
    cd "$BACKEND/public"
    PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-4}" setsid -f php \
      -d upload_max_filesize=10M \
      -d post_max_size=12M \
      -S 127.0.0.1:8000 \
      "$BACKEND/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php" \
      > "$LOG_DIR/gpms-backend.log" 2>&1
  )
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
