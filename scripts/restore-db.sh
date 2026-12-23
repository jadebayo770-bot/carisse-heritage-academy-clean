#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Restore a backup created by scripts/backup-db.sh into DATABASE_URL.
#
# Usage:
#   scripts/restore-db.sh backups/cais-backup-20261223-031500.dump
#   scripts/restore-db.sh --yes backups/cais-backup-20261223-031500.dump
#
# WARNING: existing objects in the target database are dropped and replaced.
# Always restore into an empty or dedicated database, and stop the app first.
# Requires `pg_restore` (PostgreSQL client tools).
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

CONFIRM=1
FILE=""
for arg in "$@"; do
  case "$arg" in
    --yes|-y) CONFIRM=0 ;;
    -h|--help)
      echo "Usage: scripts/restore-db.sh [--yes] <backup.dump>"
      exit 0
      ;;
    *) FILE="$arg" ;;
  esac
done

if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "ERROR: Backup file not found. Usage: scripts/restore-db.sh [--yes] <backup.dump>" >&2
  exit 1
fi

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      DATABASE_URL=*) export "DATABASE_URL=${line#DATABASE_URL=}" ;;
    esac
  done < .env
  DATABASE_URL="${DATABASE_URL%\"}"
  DATABASE_URL="${DATABASE_URL#\"}"
  export DATABASE_URL
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set. Set it in the environment or in .env." >&2
  exit 1
fi

if ! command -v pg_restore >/dev/null 2>&1; then
  echo "ERROR: pg_restore was not found. Install the PostgreSQL client tools." >&2
  exit 1
fi

if [ "$CONFIRM" -eq 1 ]; then
  echo "This will REPLACE the data in the database configured by DATABASE_URL:"
  echo "  ${DATABASE_URL%%\?*}"
  printf "Type 'restore' to continue: "
  read -r answer
  if [ "$answer" != "restore" ]; then
    echo "Restore cancelled."
    exit 1
  fi
fi

# --clean --if-exists drops existing objects first; stop on real errors only.
pg_restore --dbname="$DATABASE_URL" --clean --if-exists --no-owner --no-privileges --single-transaction "$FILE"

echo "Restore complete. Run 'npx prisma migrate deploy' to apply any newer migrations."
