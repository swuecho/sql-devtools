# SQL Redux DevTools

An interactive **Redux DevTools for SQL** powered by [`blood-pg`](https://github.com/anomalyco/blood) — written with a **Blood** HTTP/PostgreSQL backend (`pkg/http` + `pkg/pg` + `std.json`) and a **React/Vite** web UI.

## Features

- **Action Timeline & Time-Travel Scrubber:** Every SQL execution automatically records a `blood-pg` `MARK` (`step-1`, `step-2`, ...) with duration and change badges (`+added`, `~changed`, `-removed`, `DDL`). Scrub backward and forward with `Prev` / `Next` / slider.
- **Per-Step & Cumulative Diff Inspector:** Uses `blood-pg`'s `SHOW CHANGES SINCE MARK` and `SHOW CHANGES SINCE MARK ... IN <table>` to display schema (`DDL`) diffs and field-by-field row `before → after` JSON diffs.
- **Historical State Browser (`SET pgd.as_of`):** Inspect every table's exact rows as they existed at any past step, or run read-only `SELECT` queries against a historical mark (`Query As-Of`).
- **One-Click Demos:** Built-in *Bank Transfer + Trigger* and *Schema Migration Diff* scenarios.

## Quick Start

```sh
# 1. Local playground (spawns blood-pg on :5433 + UI on :8787)
./start.sh

# 2. Inspect an existing blood-pg .db file in safe external mode
./start.sh --db /path/to/my.db

# 3. Attach directly to an already-running blood-pg server (no local pgd spawned)
./start.sh --attach "postgres://postgres@127.0.0.1:5433/postgres?sslmode=disable"
```

You can also switch databases dynamically from the UI using the **Connect DB** button (and pull new external commits with **Sync**).

Environment overrides:
- `PGD_BIN` (default `/Users/hwu/dev/blood-pg/build/pgd`)
- `DB_PATH` (default `./data/playground.db`)
- `PG_PORT` (default `5433`)
- `PORT` (default `8787`)
- `PG_URL` / `ATTACH=1` (attach to an external `blood-pg` server directly)
