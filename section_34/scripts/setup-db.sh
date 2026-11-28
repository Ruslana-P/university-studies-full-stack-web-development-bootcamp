#!/usr/bin/bash
# Creates a Postgres cluster for this project, starts it on port 5433,
# and loads queries.sql into the database named booknotes.
# Port 5432 is already used by another server on this machine.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="${BOOKNOTES_PGDATA:-$HOME/.local/share/booknotes-pg}"
PORT="${PGPORT:-5433}"

if [ ! -f "$DATA/PG_VERSION" ]; then
  mkdir -p "$(dirname "$DATA")"
  initdb \
    -D "$DATA" \
    --username="$USER" \
    --auth-local=trust \
    --auth-host=trust \
    --encoding=UTF8 \
    --locale=C \
    --no-instructions
fi

if ! pg_ctl -D "$DATA" status >/dev/null 2>&1; then
  pg_ctl \
    -D "$DATA" \
    -l "$DATA/server.log" \
    -o "-p ${PORT} -k /tmp -c listen_addresses=127.0.0.1" \
    start
fi

for _ in 1 2 3 4 5 6 7 8 9 10; do
  if pg_isready -h 127.0.0.1 -p "$PORT" >/dev/null 2>&1; then
    break
  fi
  sleep 0.3
done

if ! psql -h 127.0.0.1 -p "$PORT" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'booknotes'" | grep -q 1; then
  createdb -h 127.0.0.1 -p "$PORT" booknotes
fi

psql -h 127.0.0.1 -p "$PORT" -d booknotes -f "$ROOT/queries.sql"
echo "booknotes is ready at postgresql://${USER}@127.0.0.1:${PORT}/booknotes"
