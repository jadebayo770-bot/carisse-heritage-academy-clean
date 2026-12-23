#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Backup the School Management System PostgreSQL database.
#
# Usage:
#   npm run backup                 # uses DATABASE_URL from the environment or .env
#   scripts/backup-db.sh           # same
#   BACKUP_DIR=/var/backups/cais scripts/backup-db.sh
#
# Requires `pg_dump` (the PostgreSQL client tools) on the machine.
# The backup is a compressed custom-format dump that `scripts/restore-db.sh`
# can restore. Old backups beyond BACKUP_KEEP (default 14) are removed.
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  # Load simple KEY=VALUE lines from .env without executing arbitrary shell code.
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      DATABASE_URL=*) export "DATABASE_URL=${line#DATABASE_URL=}" ;;
    esac
  done < .env
  # Strip optional surrounding quotes.
  DATABASE_URL="${DATABASE_URL%\"}"
  DATABASE_URL="${DATABASE_URL#\"}"
  export DATABASE_URL
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set. Set it in the environment or in .env." >&2
  exit 1
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "ERROR: pg_dump was not found. Install the PostgreSQL client tools, or use:" >&2
  echo "  docker compose exec -T db pg_dump -U <user> -d <db> -Fc > backups/cais-\$(date +%F-%H%M%S).dump" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"
mkdir -p "$BACKUP_DIR"

STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/cais-backup-$STAMP.dump"

# --format=custom creates a compressed, selective-restore dump.
pg_dump --dbname="$DATABASE_URL" --format=custom --no-owner --no-privileges --file="$FILE"
chmod 600 "$FILE"

SIZE="$(du -h "$FILE" | cut -f1)"
echo "Backup written: $FILE ($SIZE)"

# Retention: keep the newest $BACKUP_KEEP dumps, remove the rest.
if [ "$BACKUP_KEEP" -gt 0 ] 2>/dev/null; then
  ls -1t "$BACKUP_DIR"/cais-backup-*.dump 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))" | while IFS= read -r old; do
    rm -f -- "$old"
    echo "Removed old backup: $old"
  done
fi
