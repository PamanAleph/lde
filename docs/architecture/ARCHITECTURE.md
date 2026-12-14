# Architecture: Learning Diagnostics Engine (demo)

Contracts and reasoning: [adr-001-lde-demo.md](adr-001-lde-demo.md).

## Stack
Next.js App Router (one fullstack app), TS strict, Tailwind, Arc UI (CSS modules, `data-accent="blue"`), pnpm, Drizzle + Neon (`neon-serverless` Pool), Zod, Vitest, Playwright. No deployment.

## Structure
```
src/app/            routes only (api/ = route handlers)
src/features/<d>/   student, mentor, family, author, admin, demo
                    components/ server/ actions.ts schema.ts types.ts
src/shared/         domain events config db auth engine pipeline seed ui
src/components/arc/ vendored Arc
```
`app -> features -> shared`. Features never import each other; `app` composes them. `shared` imports no feature. Engine is pure. Enforced by `depcruise` in `pnpm lint`.

## Data
- Master: users, cohorts, cohort_members, guardians, topics, misconceptions, questions (versioned), options, exams, exam_questions, sessions, rule_versions, signal_feedback, student_responses, family_summaries.
- Log: events (insert only; deleted only by demo reset and guest cleanup).
- Derived, per rule version, rebuildable: answer_features, topic_scores, flags, item_stats, signals.
- Human input joins derived rows by `matchKey = studentId:topicId:kind`.

## Flow
tracker -> `POST /api/events` -> `ingestEvents` (one transaction, row lock) -> on ended session `processSession` -> derived tables -> pages read them; mentor polls `/api/mentor/feed` every 3 s. Rule change: `recomputeAll` (preview in memory, or write).

## Endpoints
`POST /api/events`, `GET /api/mentor/feed`, `POST /api/cron/recompute`, `POST /api/demo/reset`. All other writes are server actions.

## Rules
- Thresholds only in `rule_versions.config`.
- Auth: HMAC-signed cookie; proxy guard plus per-query role and ownership check.
- Plain Drizzle queries; no Postgres functions.
- lint, typecheck, test, build need no env. `LDE_DB=pglite` runs without Neon.
- Never commit `.env*.local` or `docs/_ref/`.
