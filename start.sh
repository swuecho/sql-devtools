#!/bin/sh
set -eu

DIR="$(cd "$(dirname "$0")" && pwd)"
PGD_BIN="${PGD_BIN:-}"
if [ -z "$PGD_BIN" ]; then
  if command -v pgd >/dev/null 2>&1; then
    PGD_BIN="$(command -v pgd)"
  elif [ -x "$DIR/../blood-pg/build/pgd" ]; then
    PGD_BIN="$DIR/../blood-pg/build/pgd"
  else
    PGD_BIN="$DIR/../blood-pg/build/pgd"
  fi
fi
DB_PATH="${DB_PATH:-$DIR/data/playground.db}"
PG_PORT="${PG_PORT:-5433}"
HTTP_PORT="${PORT:-8787}"
ATTACH_URL="${PG_URL:-}"
ATTACH_MODE="${ATTACH:-0}"

while [ $# -gt 0 ]; do
  case "$1" in
    --attach)
      [ $# -ge 2 ] || { echo "error: --attach requires a postgres:// URL" >&2; exit 1; }
      ATTACH_URL="$2"
      ATTACH_MODE="1"
      shift 2
      ;;
    --db)
      [ $# -ge 2 ] || { echo "error: --db requires a .db file path" >&2; exit 1; }
      DB_PATH="$2"
      ATTACH_MODE="1"
      shift 2
      ;;
    --port)
      [ $# -ge 2 ] || { echo "error: --port requires a port number" >&2; exit 1; }
      HTTP_PORT="$2"
      shift 2
      ;;
    -h|--help)
      cat <<'EOF'
usage: start.sh [options]
  (default)             Start a local blood-pg playground and UI on http://127.0.0.1:8787
  --db FILE.db          Start blood-pg on an existing .db file in safe external mode
  --attach PG_URL       Attach directly to an already-running blood-pg server (no local pgd spawned)
  --port PORT           HTTP port for the DevTools UI (default: 8787)
EOF
      exit 0
      ;;
    *)
      echo "unknown option: $1 (try --help)" >&2
      exit 1
      ;;
  esac
done

if [ ! -x "$DIR/build/sql-devtools" ]; then
  echo "Building Blood backend..."
  (cd "$DIR" && PATH="$HOME/.blood/bin:$PATH" blood build -o build/sql-devtools)
fi

if [ ! -d "$DIR/ui/dist" ]; then
  echo "Building React UI..."
  (cd "$DIR/ui" && npm run build)
fi

if [ -n "$ATTACH_URL" ]; then
  echo "Attaching SQL Redux DevTools at http://127.0.0.1:$HTTP_PORT -> $ATTACH_URL"
  PORT="$HTTP_PORT" \
  PG_URL="$ATTACH_URL" \
  ATTACH="1" \
  UI_DIR="$DIR/ui/dist" \
  exec "$DIR/build/sql-devtools"
fi

mkdir -p "$(dirname "$DB_PATH")"

if [ ! -x "$PGD_BIN" ]; then
  echo "error: blood-pg binary not found at $PGD_BIN" >&2
  echo "set PGD_BIN=/path/to/pgd, put pgd on PATH, or build blood-pg via ./tools/build.sh" >&2
  exit 1
fi

"$PGD_BIN" "$DB_PATH" "$PG_PORT" >/tmp/sql-devtools-pgd.log 2>&1 &
PGD_PID=$!
trap 'kill "$PGD_PID" 2>/dev/null || true' EXIT INT TERM

sleep 0.5
echo "Starting SQL Redux DevTools at http://127.0.0.1:$HTTP_PORT (blood-pg on :$PG_PORT, db: $DB_PATH)"
PORT="$HTTP_PORT" \
PG_URL="postgres://postgres@127.0.0.1:$PG_PORT/postgres?sslmode=disable" \
ATTACH="$ATTACH_MODE" \
UI_DIR="$DIR/ui/dist" \
"$DIR/build/sql-devtools"
