#!/usr/bin/env bash
# Builds a small database shaped like Supabase, runs every migration in it, and then tries to break in (check.py).
# Needs PostgreSQL 15 or newer and Python 3 on this computer. Nothing here touches the real project.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
if [ "$(id -u)" = 0 ]; then exec su postgres -s /bin/bash -c "'$here/run.sh'"; fi  # Postgres refuses to run as root

bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
export PATH="${bin:+$bin:}$PATH" PGHOST PGPORT=5599 PGDATABASE=postgres PGOPTIONS="--client-min-messages=warning"
PGHOST="$(mktemp -d)"
trap 'pg_ctl -D "$PGHOST/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$PGHOST"' EXIT
initdb -D "$PGHOST/data" -U super -A trust >/dev/null
pg_ctl -D "$PGHOST/data" -o "-p $PGPORT -k $PGHOST -c listen_addresses=''" -l "$PGHOST/log" -w start >/dev/null

run() { psql -v ON_ERROR_STOP=1 -qAt "$@"; }
run -U super -f "$here/like_supabase.sql"
newest="$(ls "$here"/../migrations/*.sql | tail -1)"
for f in "$here"/../migrations/*.sql; do
  if [ "$f" = "$newest" ]; then python3 "$here/check.py" before; fi  # there are people and chats already when the newest one runs
  run -U owner_ -f "$f" >/dev/null
done
run -U owner_ -f "$newest" >/dev/null  # running it twice by mistake is fine
python3 "$here/check.py" after
