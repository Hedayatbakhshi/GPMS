#!/usr/bin/env bash
# ============================================================================
# GPMS — database restore (SEC-039..042)
#   Restores a backup from database/backup/ (or any .sql.gz / .sql file).
#   DANGER: this DROPS and recreates the target schema — run only when you
#   intend to replace current data.
#   Usage:  ./scripts/restore.sh                 # pick interactively
#           ./scripts/restore.sh database/backup/gpms-20260101-020000.sql.gz
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$ROOT/database/backup"
HOST="${GPMS_DB_HOST:-127.0.0.1}"
PORT="${GPMS_DB_PORT:-3307}"
USER="${GPMS_DB_USER:-root}"
DB="${GPMS_DB_NAME:-gpms}"

GREEN='\033[1;32m'; YELLOW='\033[1;33m'; RED='\033[1;31m'; NC='\033[0m'
ok()  { printf "${GREEN}[restore]${NC} %s\n" "$*"; }
warn(){ printf "${YELLOW}[restore]${NC} %s\n" "$*"; }
die() { printf "${RED}[restore]${NC} %s\n" "$*" >&2; exit 1; }

CLIENT="$(command -v mariadb || command -v mysql || true)"
[ -n "$CLIENT" ] || die "mariadb/mysql client not found"

DEFAULT_OPTS=(-h "$HOST" -P "$PORT" -u "$USER")
[ -n "${GPMS_DB_PASS:-}" ] && DEFAULT_OPTS+=(-p"$GPMS_DB_PASS")

# --- Pick the file ---------------------------------------------------------
FILE="${1:-}"
if [ -z "$FILE" ]; then
  mapfile -t DUMPS < <(ls -1t "$BACKUP_DIR"/gpms-*.sql.gz 2>/dev/null || true)
  [ "${#DUMPS[@]}" -gt 0 ] || die "No backups found in $BACKUP_DIR"
  warn "Available backups:"
  for i in "${!DUMPS[@]}"; do
    printf "  %2d) %s\n" "$((i + 1))" "${DUMPS[$i]}"
  done
  read -rp "Select a backup to restore [1]: " CHOICE
  CHOICE="${CHOICE:-1}"
  FILE="$BACKUP_DIR/${DUMPS[$((CHOICE - 1))]}"
fi

[ -f "$FILE" ] || die "Backup file not found: $FILE"

warn "This will DROP and recreate database '$DB' from:"
warn "  $FILE"
read -rp "Type YES to confirm: " CONFIRM
[ "$CONFIRM" = "YES" ] || die "Aborted (expected 'YES')."

# --- Restore ---------------------------------------------------------------
# Recreate the schema so the backup always applies cleanly.
"$CLIENT" "${DEFAULT_OPTS[@]}" -e "DROP DATABASE IF EXISTS \`$DB\`; CREATE DATABASE \`$DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" \
  || die "Failed to recreate database '$DB'"

case "$FILE" in
  *.gz) gunzip -c "$FILE" | "$CLIENT" "${DEFAULT_OPTS[@]}" "$DB" ;;
  *)    "$CLIENT" "${DEFAULT_OPTS[@]}" "$DB" < "$FILE" ;;
esac

ok "Restored '$DB' from $FILE"
ok "Verify with: mariadb -h $HOST -P $PORT -u $USER $DB -e 'SHOW TABLES;'"
