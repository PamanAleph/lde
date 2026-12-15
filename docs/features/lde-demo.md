# Feature: Learning Diagnostics Engine demo

PRD: `docs/prd/lde-demo.md`. Contracts: `docs/architecture/adr-001-lde-demo.md`. Structure: `docs/architecture/ARCHITECTURE.md`. All names and data are fictional.

## What shipped
- Behaviour events from question practice become mentor signals with evidence and a way to check them. The mentor decides.
- Screens for student, mentor, question author, admin, family (token link) and guest (`/try`).
- Engine with detections D1 to D5, "perlu dicek mentor", SPT, segments and priority. Versioned rule config with preview and recompute.
- Seeded demo class, demo reset, event log panel. No deployment.

## Run
Needs Node >= 22 and pnpm. No database server needed.
```
pnpm install
cp .env.example .env.local   # set LDE_DB=pglite, DEMO_MODE=true
pnpm seed --seed 42
pnpm dev
```
- Checks (no env needed): `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- E2E: `pnpm exec playwright install chromium` once, then `pnpm test:e2e`
- PGlite (`.pglite/`) allows one process: stop `pnpm dev` before `pnpm seed` or `pnpm check`.
- Neon: set `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, `APP_BASE_URL`, leave `LDE_DB` empty, run `pnpm db:migrate` then `pnpm seed --seed 42` (**wipes every table**).

## How it works
- Tracker -> `POST /api/events` -> `ingestEvents` (one transaction, row locks) -> `processSession` once the session ends -> derived tables -> pages. Mentor polls `/api/mentor/feed` every 3 s.
- Events are insert only (deleted only by demo reset and guest cleanup). Derived tables are rebuilt from events per rule version.
- Human input (feedback, responses) joins derived rows by `matchKey = studentId:topicId:kind`, so it survives recompute.
- Engine is pure (no I/O, clock or randomness). Thresholds come only from the rule config.
- Dependencies go `app -> features -> shared`. Features never import each other. `depcruise` in `pnpm lint` enforces this.

Extending:
- New detection: `src/shared/engine/detections.ts`, `templates.ts`, `src/shared/config`, `src/shared/domain` (kinds, labels).
- New event type: `src/shared/events`, `src/features/student/tracker`, `src/shared/pipeline`.
- Schema change: `src/shared/db/schema.ts`, then `pnpm db:generate`.
- Read AGENTS.md first: this Next.js version differs from older ones.

## Key files
- `src/shared/engine/` detections, scores, features, trails
- `src/shared/pipeline/` load -> engine -> write
- `src/shared/db/` schema and client; `drizzle/` migrations
- `src/shared/seed/` generator and question bank
- `src/shared/auth/`, `src/proxy.ts` signed role cookie and route guard
- `src/features/<domain>/` components, server queries, actions; `src/app/` routes
- `scripts/` migrate, seed, check
- `tests/unit/`, `tests/integration/`, `tests/e2e/`

## Differences from the design
- After "Kirim jawaban" the student goes straight to the next unanswered question. The design's confirmation panel and "Soal berikutnya" button are gone, and no correctness is shown. A screen reader announces "Jawaban tersimpan, n dari m soal". With nothing left to answer the screen stays and says to press "Selesai".
- Answered questions stay reachable with "Kembali ke soal N" and are read only.

## Known limitations
- Neon migration and seed have never been run. Only PGlite is verified.
- A crafted client can use `seq` gaps to fill a never-answered question after seeing the result. Timing events could be shifted the same way. Accepted because real late batches must be accepted.
- Reloading, closing the tab or going back only flushes events; the student continues the session. A session ends by the exit button (`ditinggalkan`), finishing (`selesai`), the server deadline `startedAt + timeLimitSec` (`waktu_habis`), or 30 minutes without events (`ditinggalkan`). The deadline never pauses.
- An idle session closes only when some request runs `closeStaleSessions` (student, mentor or cron traffic).
- Events stamped up to 30 s after the deadline still count; later ones are dropped. A client that leaves seq gaps can still fill a never-answered question inside that window; answered questions cannot be rewritten.
- The open "perlu dicek mentor" (`D1_VERIFY`) carry-over holds only within one rule version. A new version starts from its own detections.
- `/demo` and guest access have no password and no rate limit. Never store real student data.
- Dark theme and reduced motion are not verified.
- TypeScript 6 and ESLint 9 are kept for tooling compatibility. Check the tooling before upgrading.
- Proof of concept only: thresholds are not validated against real learning outcomes or mentor judgement.
