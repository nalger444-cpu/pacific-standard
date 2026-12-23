#!/usr/bin/env bash
# Start, stop, or reset a local Postgres for development and guard verification.
#
#   ./scripts/dev-db.sh start    # init (if needed) and start on $PGPORT
#   ./scripts/dev-db.sh stop
#   ./scripts/dev-db.sh reset    # drop and recreate the database, re-apply migrations
#   ./scripts/dev-db.sh verify   # apply migrations then run the guard assertions
#
# Notes for anyone (or any agent) repeating this in a container:
#   - initdb refuses to run as root, so this runs as the `postgres` user.
#   - PGDATA must live somewhere that user can traverse; a path under /tmp owned
#     by root will fail with "Permission denied" even after chown on the leaf.
set -euo pipefail

PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
PGDATA="${PGDATA:-/var/lib/postgresql/psdata}"
PGPORT="${PGPORT:-55432}"
DB_NAME="${DB_NAME:-pacific_standard}"
ADMIN_URL="postgresql://postgres@127.0.0.1:${PGPORT}/postgres"
export DATABASE_URL="${DATABASE_URL:-postgresql://postgres@127.0.0.1:${PGPORT}/${DB_NAME}}"

as_postgres() { su postgres -c "$1"; }

cmd_start() {
  id postgres >/dev/null 2>&1 || useradd -m -s /bin/bash postgres
  install -d -o postgres -g postgres "$(dirname "$PGDATA")"

  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    rm -rf "${PGDATA:?}"
    as_postgres "$PGBIN/initdb -D $PGDATA -U postgres --auth=trust --encoding=UTF8" >/dev/null
  fi

  if as_postgres "$PGBIN/pg_ctl -D $PGDATA status" >/dev/null 2>&1; then
    echo "already running on port $PGPORT"
  else
    as_postgres "$PGBIN/pg_ctl -D $PGDATA -o '-p $PGPORT -c listen_addresses=127.0.0.1' -l $PGDATA/server.log start -w" >/dev/null
    echo "started on port $PGPORT"
  fi

  psql "$ADMIN_URL" -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1 \
    || psql "$ADMIN_URL" -qc "CREATE DATABASE $DB_NAME;"
  echo "DATABASE_URL=$DATABASE_URL"
}

cmd_stop() {
  as_postgres "$PGBIN/pg_ctl -D $PGDATA stop -w" >/dev/null 2>&1 && echo "stopped" || echo "not running"
}

cmd_reset() {
  cmd_start >/dev/null
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DB_NAME;"
  psql "$ADMIN_URL" -qc "CREATE DATABASE $DB_NAME;"
  npm run db:migrate
  echo "reset complete"
}

cmd_verify() {
  cmd_start >/dev/null
  npm run db:migrate
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f lib/db/verify-guards.sql 2>&1 \
    | grep -E 'PASS|FAIL' | sed 's/^psql:[^ ]* //; s/^NOTICE:  //'
}

case "${1:-}" in
  start)  cmd_start ;;
  stop)   cmd_stop ;;
  reset)  cmd_reset ;;
  verify) cmd_verify ;;
  *) echo "usage: $0 {start|stop|reset|verify}" >&2; exit 2 ;;
esac
