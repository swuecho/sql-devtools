#!/bin/sh
set -eu

DIR="$(cd "$(dirname "$0")" && pwd)"
PGD_BIN="${PGD_BIN:-/Users/hwu/dev/blood-pg/build/pgd}"
DB_PATH="${DB_PATH:-$DIR/data/playground.db}"
PG_PORT="${PG_PORT:-5433}"
HTTP_PORT="${PORT:-8787}"

mkdir -p "$(dirname "$DB_PATH")"

if [ ! -x "$PGD_BIN" ]; then
  echo "error: blood-pg binary not found at $PGD_BIN" >&2
  echo "build it first in /Users/hwu/dev/blood-pg via: BLOOD_TOOLCHAIN=0.0.23 ./tools/build.sh" >&2
  exit 1
fi

if [ ! -x "$DIR/build/sql-devtools" ]; then
  echo "Building Blood backend..."
  (cd "$DIR" && PATH="$HOME/.blood/bin:$PATH" blood build -o build/sql-devtools)
fi

if [ ! -d "$DIR/ui/dist" ]; then
  echo "Building React UI..."
  (cd "$DIR/ui" && npm run build)
fi

"$PGD_BIN" "$DB_PATH" "$PG_PORT" >/tmp/sql-devtools-pgd.log 2>&1 &
PGD_PID=$!
trap 'kill "$PGD_PID" 2>/dev/null || true' EXIT INT TERM

sleep 0.4
echo "Starting SQL Redux DevTools at http://127.0.0.1:$HTTP_PORT (blood-pg on :$PG_PORT, db: $DB_PATH)"
PORT="$HTTP_PORT" \
PG_URL="postgres://postgres@127.0.0.1:$PG_PORT/postgres?sslmode=disable" \
UI_DIR="$DIR/ui/dist" \
"$DIR/build/sql-devtools"
