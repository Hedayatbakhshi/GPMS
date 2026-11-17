#!/usr/bin/env bash
# ============================================================================
# GPMS — stop everything started by ./start.sh
#   Stops: Vite UI (:5173) + Laravel API (:8000) + MariaDB (:3307)
#   Usage: ./stop.sh   (or: bash stop.sh)
# ============================================================================
set -uo pipefail

GREEN='\033[1;32m'; YELLOW='\033[1;33m'; RED='\033[1;31m'; NC='\033[0m'
log()  { printf "${GREEN}[gpms]${NC} %s\n" "$*"; }
warn() { printf "${YELLOW}[gpms]${NC} %s\n" "$*"; }
die()  { printf "${RED}[gpms]${NC} %s\n" "$*" >&2; exit 1; }

is_listening() { ss -tln 2>/dev/null | grep -q ":$1"; }

kill_port() { # port, label
  local port="$1" label="$2"
  if is_listening "$port"; then
    if command -v fuser >/dev/null 2>&1; then
      fuser -k "${port}/tcp" >/dev/null 2>&1 || true
    else
      local pid
      pid=$(ss -tlnp 2>/dev/null | grep ":$port" | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2)
      [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
    fi
    sleep 1
    log "Stopped $label (port $port)"
  else
    warn "$label (port $port) was not running"
  fi
}

# Frontend and backend first (they hold the DB connections), then the DB.
kill_port 5173 "Frontend (Vite)"
kill_port 8000 "Backend (Laravel)"

# The database is a local mariadbd started by ./start.sh (or, on older
# installs, a hand-maintained helper script in the same directory). Shut down
# cleanly through its socket/port, and only fall back to killing the port when
# that is refused.
DB_DIR="${GPMS_DB_DIR:-$HOME/.gpms-mysql}"
if is_listening 3307; then
  if [ -x "$DB_DIR/stop.sh" ]; then
    "$DB_DIR/stop.sh" || die "Failed to stop MariaDB"
  elif command -v mariadb-admin >/dev/null 2>&1 \
    && mariadb-admin --protocol=TCP -h127.0.0.1 -P3307 -uroot shutdown >/dev/null 2>&1; then
    log "Stopped Database (port 3307)"
  else
    kill_port 3307 "Database (MariaDB)"
  fi
else
  warn "Database (port 3307) was not running"
fi

log "All GPMS services stopped."
