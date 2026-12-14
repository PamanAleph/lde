# Learning Diagnostics Engine (demo)

Docs: [PRD](docs/prd/lde-demo.md), [architecture](docs/architecture/ARCHITECTURE.md), [ADR-001](docs/architecture/adr-001-lde-demo.md).

All names and numbers are fictional.

## Run locally (no database server needed)

```
pnpm install
cp .env.example .env.local   # set LDE_DB=pglite, DEMO_MODE=true
pnpm seed --seed 42
pnpm dev
```

PGlite stores data in `.pglite/` and allows one process at a time: stop `pnpm dev` before `pnpm seed` or `pnpm check`.

## Run against Neon

Set `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, `APP_BASE_URL` in `.env.local` and leave `LDE_DB` empty.

```
pnpm db:migrate
pnpm seed --seed 42    # wipes every table first
```

## Commands

| Command | Does |
|---|---|
| `pnpm lint && pnpm typecheck && pnpm test && pnpm build` | Checks; no env needed |
| `pnpm test:e2e` | Seeds PGlite and runs Playwright (`pnpm exec playwright install chromium` once) |
| `pnpm check` | Prints the mentor queue and question findings |
| `pnpm db:generate` | Creates a migration after a schema change |

## Environment

| Name | Use |
|---|---|
| `DATABASE_URL` | Postgres (Neon) connection |
| `LDE_DB` | `pglite` uses a local file database and wins over `DATABASE_URL` |
| `SESSION_SECRET` | Signs the role cookie; required in production |
| `CRON_SECRET` | `x-cron-secret` header of `POST /api/cron/recompute` |
| `DEMO_MODE` | `true` enables demo reset |
| `APP_BASE_URL` | Base of the QR code and family links |

`/demo` signs in as any role without a password. This is a demo and must not hold real student data.
