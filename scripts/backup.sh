#!/usr/bin/env bash
# ============================================================================
# GPMS — database backup (SEC-039..042)
#   Dumps the `gpms` schema into database/backup/ as a timestamped, gzipped
#   SQL file and prunes old dumps (keeps KEEP last).
#   Usage:  ./scripts/backup.sh           (or: bash scripts/backup.sh)
#   Cron:   30 2 * * *  /home/arch/Projects/GPMS/scripts/backup.sh
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$ROOT/database/backup"
HOST="${GPMS_DB_HOST:-127.0.0.1}"
PORT="${GPMS_DB_PORT:-3307}"
USER="${GPMS_DB_USER:-root}"
DB="${GPMS_DB_NAME:-gpms}"
KEEP="${GPMS_BACKUP_KEEP:-14}"

GREEN='\033[1;32m'; RED='\033[1;31m'; NC='\033[0m'
ok()  { printf "${GREEN}[backup]${NC} %s\n" "$*"; }
die() { printf "${RED}[backup]${NC} %s\n" "$*" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"

# `-p` with no password on the command line: mariadb-dump/mysqldump prompts
# only when the server requires it (our dev server is passwordless).
DEFAULT_OPTS=(-h "$HOST" -P "$PORT" -u "$USER")
[ -n "${GPMS_DB_PASS:-}" ] && DEFAULT_OPTS+=(-p"$GPMS_DB_PASS")

STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/gpms-$STAMP.sql.gz"

# Use whichever dump client exists (MariaDB on this box).
DUMPER="$(command -v mariadb-dump || command -v mysqldump || true)"
[ -n "$DUMPER" ] || die "mariadb-dump/mysqldump not found"

# --single-transaction: consistent snapshot without locking (InnoDB).
# --routines --triggers: keep stored routines and triggers (if any).
"$DUMPER" "${DEFAULT_OPTS[@]}" --single-transaction --routines --triggers \
    "$DB" | gzip > "$OUT"

[ -s "$OUT" ] || die "Backup produced an empty file — refusing to keep it (removed)."

ok "Backup written: $OUT ($(du -h "$OUT" | cut -f1))"

# Prune old dumps, keeping the newest $KEEP.
REMOVED="$(ls -1t "$BACKUP_DIR"/gpms-*.sql.gz 2>/dev/null | tail -n +$((KEEP + 1)))"
if [ -n "$REMOVED" ]; then
  echo "$REMOVED" | xargs -r rm -f
  ok "Pruned $(echo "$REMOVED" | wc -l) old backup(s), keeping the latest $KEEP"
fi

ok "Done. Latest backup: $(ls -1t "$BACKUP_DIR"/gpms-*.sql.gz | head -1)"
