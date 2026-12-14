# Learning Diagnostics Engine (demo)

Docs: [PRD](docs/prd/lde-demo.md), [architecture](docs/architecture/ARCHITECTURE.md), [ADR-001](docs/architecture/adr-001-lde-demo.md).

```
pnpm install
pnpm dev
pnpm lint && pnpm typecheck && pnpm test && pnpm build   # no env needed
```

Environment variables (put values in `.env.local`, never commit): `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, `DEMO_MODE`, `APP_BASE_URL`, `LDE_DB`.

Status: scaffold and contracts only. Queries, actions and routes throw `not implemented`.
