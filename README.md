# SQL Redux DevTools

An interactive **Redux DevTools for PostgreSQL** powered by [`blood-pg`](https://github.com/anomalyco/blood) — written with an idiomatic **Blood** (`@derive(http.Api)` + `pkg/pg` + `std.json`) backend and a **Cloudflare Kumo UI** (`@cloudflare/kumo` + Tailwind v4 + React 19) frontend.

![SQL Redux DevTools UI](docs/screenshot.png)

## Features

- **Action Timeline & Time-Travel Scrubber:** Every SQL execution automatically records a `blood-pg` `MARK` (`step-1`, `step-2`, …) with duration and change badges (`+added`, `~changed`, `-removed`, `DDL`). Filter by **Marks** or **All commits**, paginate through large histories in descending time order, and scrub with buttons, slider, or keyboard (`[` / `]`, `Alt+↑` / `Alt+↓`).
- **Per-Step, Cumulative & `Compare A → B` Diffs:** Inspect schema (`DDL`) and field-by-field JSON row diffs (`before → after`) for the current step, from any mark to Latest (`SHOW CHANGES SINCE MARK`), or between **any two historical marks** (`POST /api/diff-range`).
- **Lazy Historical State Browser (`SET pgd.as_of`):** Browse every table across all user schemas as it existed at any step—with 50-row server-side pagination, clickable column sorting, and read-only **Query As-Of**.
- **Click-to-Insert Schema Drawer:** Inspect tables, columns, types, defaults, and indexes at the active mark; click any table or column to insert it directly into the SQL editor.
- **External DB Attach, Saved Connections & Live Watch:** Connect to any running `blood-pg` server non-destructively (hydrating `SHOW HISTORY ALL`), switch between saved connections in 1 click, drop named `+ Mark`s, **Fork DB** into a new `.db` file (`RESTORE TO ... INTO ...`), and toggle **Live** 2-second auto-sync.
- **One-Click Demos:** Built-in *Bank Transfer + Trigger* and *Schema Migration Diff* scenarios.

## Architecture

```text
sql-devtools/
├── main.blood        # CLI env config, startup timeline hydration, http.serve
├── api.blood         # @derive(http.Api) service DevToolsApi + loopback test
├── state.blood       # Thread-safe DevToolsState layer (Shared<Mutex<StoreState>>)
├── db.blood          # pkg/pg queries, SHOW CHANGES, pgd.as_of, RESTORE, schema
├── types.blood       # @derive(std.Json) DTOs & password-redacting URL helpers
├── start.sh          # Portable launcher (local playground, --db, or --attach)
└── ui/               # React 19 + Vite + Cloudflare Kumo UI + Tailwind v4
```

## Quick Start

Requires [Blood](https://github.com/anomalyco/blood) (`0.0.26+`), a built `blood-pg` (`pgd`) binary, and Node.js 20+.

```sh
# 1. Local playground (spawns blood-pg on :5433 + UI on :8787)
./start.sh

# 2. Inspect an existing blood-pg .db file in safe external mode
./start.sh --db /path/to/my.db

# 3. Attach directly to an already-running blood-pg server (no local pgd spawned)
./start.sh --attach "postgres://postgres@127.0.0.1:5434/postgres?sslmode=disable"
```

Open **http://127.0.0.1:8787** in your browser.

### Environment Overrides
- `PGD_BIN` — path to `blood-pg`'s `pgd` binary (auto-detects `pgd` on `PATH` or `../blood-pg/build/pgd`)
- `DB_PATH` — local playground database file (default `./data/playground.db`)
- `PG_PORT` — local `blood-pg` port (default `5433`)
- `PORT` — HTTP UI/API port (default `8787`)
- `PG_URL` / `ATTACH=1` — attach directly to an external `blood-pg` server

## Development & Tests

```sh
# Blood backend checks & socketless loopback tests
blood check && blood test && blood build -o build/sql-devtools

# Frontend typecheck & production build
cd ui && npm install && npm run build
```
