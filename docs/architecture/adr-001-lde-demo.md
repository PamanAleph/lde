# ADR-001: LDE demo

## 1. Context

PRD: `docs/prd/lde-demo.md` (approved, Open questions empty). Its product rules are authoritative; this ADR only adds implementation definitions.

Stack: Next.js (current major) App Router, TS strict, Tailwind, Arc UI, pnpm, Drizzle + Neon, signed-cookie role picker, Zod, Vitest, Playwright, ulid, dependency-cruiser, qrcode. No deployment. No Postgres functions; row locks via Drizzle `.for('update')`.

## 2. Layout and ownership

Dependency direction: `app -> features/<d> -> shared`, and `-> components/arc` (vendored Arc).

```
/ (package.json, pnpm-lock, tsconfig, next/eslint/drizzle/vitest/playwright/depcruise configs,
   components.json, .env.example, .gitignore, README)          BE
drizzle/                      migrations                        BE
scripts/seed.ts, scripts/check.ts                               BE
tests/unit/  tests/integration/                                 BE
tests/e2e/                                                      FE
public/                                                         FE
src/proxy.ts                  role guard (middleware.ts if Next < 16)  BE
src/app/api/**                route handlers                    BE
src/app/** except api/        pages, layouts, globals.css       FE
src/components/arc/**         shadcn-installed                  FE (after step 0)
src/shared/ui/**              cross-feature presentational      FE
src/shared/domain/            types, vocab, family text rules   BE
src/shared/events/            Zod event schema                  BE
src/shared/config/            RuleConfig schema + defaults      BE
src/shared/db/                schema.ts, client.ts              BE
src/shared/auth/              cookie, requireRole, actions.ts   BE
src/shared/engine/            pure, no I/O                      BE
src/shared/pipeline/          load -> engine -> write           BE
src/shared/seed/              generator, bank, personas         BE
src/features/<d>/components/**                                  FE
src/features/student/tracker/**                                 FE
src/features/<d>/server/**    queries.ts (+ helpers)            BE
src/features/<d>/{actions.ts,schema.ts,types.ts}                BE
```

`<d>`: `student`, `mentor`, `family`, `author`, `admin`, `demo`. `schema.ts` = Zod inputs; `types.ts` = DTOs in section 6. Drizzle schema lives in shared because FKs and reads cross domains. Engine lives in shared (not `lib/engine`) because student, admin, author and seed use it.

**Composition.** A feature needing another's data or action gets it as a prop from a page in `src/app` (server actions may be passed as props). Components used by two features go to `shared/ui`.

**Lint enforcement.** `pnpm lint` = `eslint . && depcruise src`. `.dependency-cruiser.cjs` errors:
1. `from ^src/features/([^/]+)/` `to ^src/features/` with `pathNot ^src/features/$1/`
2. `from ^src/(shared|components)/` `to ^src/(features|app)/`
3. `from ^src/features/` `to ^src/app/`
4. `from ^src/shared/engine/` `to` anything outside `shared/{engine,domain,config,events}` and `zod`
5. `from ^src/(features/[^/]+/(components|tracker)|shared/ui)/` `to` `/server/|shared/(db|pipeline|seed)/` (type-only imports of `types.ts` are fine)

`features/*/server` and `shared/auth` (not `actions.ts`) import `server-only`; Vitest aliases it to empty.

**Scaffold (step 0, BE alone, before FE starts).** Root already holds `docs/` and `.gitignore`: generate create-next-app in a temp dir and merge (`src/`, alias `@/*` -> `src/*`). BE installs all deps, runs `pnpm dlx shadcn@latest add https://uiarc.dev/r/arc-foundation.json` and the `@uiarc/...` list in `Tokens.dc.html` (registry `"@uiarc": "https://uiarc.dev/r/{name}.json"`), writes `shared/{domain,events,config}`, every `types.ts`/`schema.ts`, and **stubs** of every `actions.ts`, `server/queries.ts` and `shared/auth` with the signatures below (body `throw new Error('not implemented')`). Then both work in parallel. FE never edits `package.json`; it asks for deps. FE adds to `layout.tsx`: `import "@/components/arc/foundation.css"`, `<html lang="id" data-accent="blue">`; to `globals.css`: `--segment-mastered:#1D4E89; --segment-slow:#9DBEE3; --segment-growing:#F2D49B; --segment-weak:#B5470F`.

### Running without DATABASE_URL
- `shared/db/client.ts` exports `getDb()` only; connects on first call. No module reads env or queries at import time.
- Driver `drizzle-orm/neon-serverless` (Pool), not `neon-http`: interactive transactions are required.
- Every DB-backed page/layout/route sets `export const dynamic = 'force-dynamic'`; no `generateStaticParams`.
- `pnpm lint`, `typecheck` (`next typegen && tsc --noEmit`), `test` (Vitest), `build` need no env.
- `drizzle-kit generate` needs no URL; `pnpm db:migrate` and `pnpm seed` fail with a clear message without it.
- Opt-in `LDE_DB=pglite`: `getDb()` uses `@electric-sql/pglite` in `.pglite/` (gitignored) and migrates on first use. Integration tests use in-memory PGlite. `pnpm test:e2e` sets `LDE_DB=pglite`, seeds, then runs.
- Env (`.env.example`, names only): `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, `DEMO_MODE`, `APP_BASE_URL`, `LDE_DB`.

## 3. Data model (`src/shared/db/schema.ts`)

Ids are `text`; times `timestamptz`; `?` = nullable; all else not null. Derived tables have **no FK into each other** and can be deleted per rule version.

| Table | Columns |
|---|---|
| users | id pk, role (`student,mentor,author,admin`), displayName, pseudonym unique, kind (`seed,guest,fixture`), createdAt |
| cohorts | id pk, name, mentorId -> users |
| cohort_members | cohortId, studentId, pk both |
| guardians | id pk, studentId, displayName, contact |
| topics | id pk, parentId?, level (`mapel,topik,subtopik`), name, examWeight real, position int |
| misconceptions | id pk, topicId, code unique, label, explanation |
| questions | pk(id, version); topicId (subtopic), text, hint, explanation, difficultyAuthor int 1..3, expectedSec int, wordCount int, status (`draf,ditinjau,kalibrasi,aktif,ditandai,pensiun`), isFixture bool, createdAt. Latest = max version |
| options | id pk (opaque, must not reveal key), questionId, version, text, isCorrect bool, misconceptionId?, position int; FK (questionId, version) |
| exams | id pk, title, topicId, timeLimitSec int, status (`draf,aktif`), isDemo bool |
| exam_questions | examId, questionId, position int, pk(examId, questionId) |
| sessions | id pk, studentId, examId, mode (`latihan,tryout`), source (`seed,live`), timeLimitSec, snapshot jsonb `{questionId,version,optionOrder[]}[]`, startedAt, endedAt?, endReason? (`selesai,waktu_habis,ditinggalkan`) |
| events | eventId pk (unique), sessionId, studentId, type, seq int, clientTs, monoMs double, serverTs, appVersion, payload jsonb. Index `(sessionId, seq)`. Insert only |
| rule_versions | id pk, label, config jsonb, note, createdBy, createdAt, activatedAt? (active = latest non-null) |
| answer_features | pk(answerId, ruleVersionId); answerId=`sessionId:questionId`, studentId, sessionId, questionId, questionVersion, subtopicId, topicId, position int, optionId, displayIndex int, isCorrect, activeSec real, zTime? real, ratioRaw real, ratioAdj real, changes int, firstCorrect, wrongMisconceptionId?, helpUsed, disrupted, answeredAt |
| topic_scores | pk(studentId, topicId, ruleVersionId); topicId = topic or subtopic; spt?, a, k, s, p, b, nEff real, answers int, sessions int, timeRatio? real, confidence, segment, history jsonb, computedAt. Index `(studentId, ruleVersionId)` |
| flags | id pk, matchKey, studentId, topicId, subtopicId, kind (FlagKind), evidence jsonb, ruleVersionId |
| item_stats | pk(questionId, questionVersion, ruleVersionId); n, pCorrect, discrimination?, distractorShare jsonb, medianSec, sLog, changeShare, d5Findings jsonb |
| signals | id pk, matchKey, studentId, topicId, subtopicId, kind, finding, evidence, action, howToCheck, confidence, priority real, spt?, evidenceAnswerIds jsonb, explain jsonb, live bool, newestEvidenceAt, status (`open,decided`), ruleVersionId, createdAt, updatedAt. Index `(status, priority desc)` |
| signal_feedback | id pk, signalId, matchKey, mentorId, verdict (`agree,disagree,wrong_label,done`), note?, sptSnapshot? real, createdAt, revokedAt? |
| student_responses | id pk, flagId, matchKey, studentId, reason (`tidak_menebak,salah_klik,label_tidak_tepat,lainnya`), text, createdAt |
| family_summaries | id pk, studentId, weekOf date, draft, finalText?, token? unique, approvedBy?, approvedAt?, expiresAt?, readAt? |

- `matchKey = studentId:topicId:kind` (topic level). `signals.id = sig_<ruleVersionId>_<matchKey>`; flags `flg_...`. Feedback and responses join by `matchKey`, so they survive recompute.
- Status (`signalStatus`, derived on every write and on review/undo), with f = newest non-revoked feedback for the matchKey: no f => `open`. Else `decided`, unless `newestEvidenceAt > f.createdAt` and (`newestEvidenceAt - f.createdAt >= limits.repeatDays` or `spt < f.sptSnapshot`) => `open` (7-day repeat rule; "worse" = lower SPT).
- `updatedAt` changes only when card content changes (reprocessing is a no-op).

## 4. Shared contracts

```ts
// shared/domain
export type Role = 'student'|'mentor'|'author'|'admin';
export type Segment = 'mastered'|'slow'|'growing'|'weak'|'insufficient';
export type Confidence = 'low'|'medium'|'high';
export type FlagKind = 'D1'|'D1_VERIFY'|'D2'|'D3'|'D4';
export type SignalKind = FlagKind|'WEAK'; // WEAK = Belum paham segment with no flag
export type Verdict = 'agree'|'disagree'|'wrong_label'|'done';
export type QuestionStatus = 'draf'|'ditinjau'|'kalibrasi'|'aktif'|'ditandai'|'pensiun';
export type D5Code = 'trap'|'confusing'|'negative_discrimination'|'label_off'|'time_consuming';
export type EndReason = 'selesai'|'waktu_habis'|'ditinggalkan';
export type ActionResult<T> = { ok: true; data: T } |
  { ok: false; error: { code: 'forbidden'|'not_found'|'invalid'|'conflict'; message: string; fields?: Record<string,string> } };
export const SEGMENT_LABEL: Record<'mentor'|'student', Record<Segment,string>>; // PRD vocabulary
export const CONFIDENCE_LABEL: Record<Confidence,string>; // belum cukup data | perkiraan | tinggi
export const KIND_LABEL: Record<SignalKind,string>;       // mentor screens only
export const FAMILY_BANNED: readonly string[]; export const FAMILY_MAX_CHARS = 320;
export function bannedTerms(text: string): string[];      // case-insensitive
```
All DTO dates are ISO strings. UI strings Indonesian.

```ts
// shared/events
type Envelope = { eventId: string /*ULID*/; studentId: string; sessionId: string; seq: number;
  clientTs: string; monoMs: number; appVersion: string };
export type ClientEvent = Envelope & (
 | { type:'session_start'; payload:{ examId:string; mode:'latihan'|'tryout'; timeLimitSec:number } }
 | { type:'session_end'; payload:{ reason:EndReason } }
 | { type:'question_shown'; payload:{ questionId:string; questionVersion:number; optionOrder:string[]; position:number /*1-based*/ } }
 | { type:'option_selected'; payload:{ questionId:string; optionId:string; displayIndex:number /*0-based*/; selectionIndex:number /*1-based*/ } }
 | { type:'answer_submitted'; payload:{ questionId:string; optionId:string } }
 | { type:'focus_lost'; payload:{ questionId:string } }
 | { type:'focus_regained'; payload:{ questionId:string; awayMs:number } }
 | { type:'help_opened'; payload:{ questionId:string; helpType:'petunjuk'|'pembahasan' } }
 | { type:'question_skipped'; payload:{ questionId:string } }
 | { type:'question_revisited'; payload:{ questionId:string } });
export const clientEventSchema: z.ZodType<ClientEvent>;
export const eventBatchSchema: z.ZodType<{ events: ClientEvent[] }>; // 1..50
export type StoredEvent = /* ClientEvent + serverTs; answer_submitted payload gains isCorrect */;
```

```ts
// shared/config  (stored in rule_versions.config; engine never imports DEFAULT_RULES)
export type RuleConfig = {
 minAnswersPerTopic:5; readingWps:6; disruptedFactor:5; reliabilityFast:0.5;
 d1:{ratioMax:0.3; minCandidates:3; minEvidence:2; chanceMargin:0.15; positionShareMin:0.5; farAboveChanceMargin:0.15};
 d2:{shareMin:0.3; minChanges:2; productive:0.1; harmful:-0.1};
 d3:{accMin:0.8; ratioMin:1.5};
 d4:{minRepeats:3; shareOfWrong:0.5; minShareCount:2};
 d5:{minAnswers:30; trapShare:0.6; confusingChangeShare:0.3; evenSpreadMax:0.1; evenMinWrong:10;
     discriminationMin:0; labelGap:2; timeFactor:2};
 spt:{wA:0.6; wK:0.15; wS:0.1; wP:0.1; wB:0.05}; fluency:{fullRatio:1; zeroRatio:2.5};
 difficultyWeights:[0.6,1.0,1.4]; recencyHalfLifeSessions:6;
 confidence:{low:5; high:12; highMinSessions:3};
 segments:{mastered:80; growing:50; slowRatio:1.5};
 priority:{target:80; fConfidence:[0.3,0.7,1.0]; fUrgency:1.0};
 limits:{perStudent:3; perMentorPerDay:10; repeatDays:7};
}; // literals show defaults; real types are number
export const ruleConfigSchema: z.ZodType<RuleConfig>; export const DEFAULT_RULES: RuleConfig;
```

## 5. Engine and pipeline (BE only)

```ts
// shared/engine
type EngineConfig = { ruleVersionId: string; rules: RuleConfig };
type EngineQuestion = { id:string; version:number; subtopicId:string; topicId:string; topicName:string;
  topicWeight:number; difficulty:1|2|3; status:QuestionStatus; expectedSec:number; wordCount:number; /*stem+options*/
  text:string; options:{ id:string; isCorrect:boolean; misconception:{id:string;code:string;label:string}|null }[] };
export function processSession(i:{ events:StoredEvent[] /*one session*/; questions:EngineQuestion[] /*all referenced by events or history*/;
  history:AnswerFeature[] /*same student, excluding this session*/; itemStats:ItemStat[]; config:EngineConfig })
  : { answers:AnswerFeature[]; topicScores:TopicScore[]; flags:Flag[]; signals:Signal[] };
export function recomputeAll(i:{ events:StoredEvent[]; questions:EngineQuestion[]; config:EngineConfig; fixtureStudentIds:string[] })
  : { answers:AnswerFeature[]; topicScores:TopicScore[]; flags:Flag[]; signals:Signal[]; itemStats:ItemStat[] };
export function computeItemStats(answers:AnswerFeature[], questions:EngineQuestion[], config:EngineConfig): ItemStat[];
export function signalStatus(s:{newestEvidenceAt:string;spt:number|null},
  f:{createdAt:string;sptSnapshot:number|null}|null, rules:RuleConfig): 'open'|'decided';
export function selectQueue<T extends {studentId:string;priority:number;live:boolean;kind:SignalKind}>(
  open:T[], decidedToday:number, rules:RuleConfig): T[];
```
`AnswerFeature, TopicScore, Flag, Signal, ItemStat` = row types of section 3 (camelCase). Deterministic: no clock, no randomness; `computedAt/createdAt/updatedAt` = newest input `serverTs`. `processSession` and `recomputeAll` share one `evaluateStudent` core. Only answered questions produce features.

Definitions (beyond PRD):
- `ratioRaw = activeSec / m`; m = item median if n >= 30 else expectedSec. Disrupted: activeSec > 5m, cut to 5m. `ratioAdj = ratioRaw / median(ratioRaw of student's medium+hard)` (1 if none). `zTime` null below n=30.
- D1 and D3 use medium/hard answers only. Answers to `kalibrasi` questions are never D1 candidates and are excluded from D4 and WEAK (WEAK also needs SPT over non-kalibrasi answers < 50 with >= 5 answers).
- Candidate: medium/hard and (activeSec < wordCount/readingWps or ratioAdj < ratioMax). Chance = 1/options.
- D1 (student x topic): some session has >= minCandidates, and >= minEvidence of: (a) candidate accuracy <= chance+margin and < non-candidate accuracy; (b) median activeSec hard <= medium; (c) one displayIndex >= positionShareMin of candidates. Missing data = evidence false.
- D1_VERIFY: >= 1 hard correct candidate and candidate accuracy > chance+farAboveChanceMargin. Evidence = those answers.
- D2: share with changes >= minChanges is >= shareMin; over those, advantage = final - first correct rate < harmful.
- D3: weighted accuracy over medium+hard >= accMin and their median ratioAdj > ratioMin. A D3 flag or a `slow` segment gives one D3 card.
- D4: top wrong tag in topic (ties by code) has count >= minRepeats, or (share of wrong >= shareOfWrong and count >= minShareCount).
- D1..D4 need >= minAnswersPerTopic answers in the topic. Flag subtopic = the one with most evidence answers.
- SPT per subtopic and per topic. Recency `0.5^(n/6)`, n = student's later sessions containing that topic. Reliability 0.5 when the answer is a candidate and student's candidate accuracy <= chance+margin.
- K: 1 at ratio <= 1, linear to 0 at 2.5. S: 1 - population sd of per-session accuracy, clamp 0..1. P: over attempts at a question in a later session than a wrong attempt at the same question, share correct; A if none. B: 1 - share of answers with help.
- Confidence: low if answers < 5 or nEff < 5; high if nEff >= 12 and sessions >= 3; else medium. low => segment `insufficient`, spt still stored, UI hides it.
- Signal spt/confidence/priority use the **topic**-level score. `explain` = `{checks:{label,value,threshold,met}[], spt:{a,k,s,p,b,weights,value,answers}, nEff, sessions, priority:{weight,gap,fConfidence,fUrgency,value}}`.
- WEAK: segment `weak` and no other flag for the student-topic. D2 productive/neutral: nothing. Max `limits.perStudent` signals per student by priority. Fixture students: features only, no scores/flags/signals, excluded from item stats.
- `selectQueue`: order live, then D1_VERIFY, then priority desc; max perStudent; take `limits.perMentorPerDay - decidedToday`.
- D5 (n >= 30): trap (a distractor >= trapShare of wrong); confusing (changeShare >= confusingChangeShare, or wrong >= evenMinWrong and max - min wrong-option share <= evenSpreadMax); negative_discrimination (Pearson of item correct vs same-session rest score < discriminationMin); label_off (observed level: pCorrect < .4 =3, <= .75 =2, else 1; gap >= labelGap); time_consuming (medianSec > timeFactor x median of medianSec of other n>=30 questions in the same subtopic; fallback expectedSec). D5 answers are not down-weighted.
- Finding/evidence/action/howToCheck: templates in engine.

```ts
// shared/pipeline  (server, used by events route, admin, cron, reset, seed)
export function ingestEvents(studentId:string, events:ClientEvent[]): Promise<{accepted:number;duplicates:number}>;
export function recompute(ruleVersionId:string): Promise<{sessions:number; signals:number; ms:number}>; // also activates
export function previewCounts(rules:RuleConfig): Promise<Record<SignalKind,number>>; // recomputeAll, no writes
export function resetToSeed(seed:number): Promise<{ms:number}>;
export function deleteExpiredGuests(olderThanHours:number): Promise<void>;
```
`ingestEvents`, one transaction: lock session rows (`for update`); reject if any session is not `studentId`'s; set isCorrect; `insert ... on conflict do nothing returning`; if the session has ended (session_end now or earlier) and something was inserted, set endedAt/endReason, lock the cohort row, run `processSession`, replace derived rows for that student's touched topics, refresh item_stats for its questions. Late batches therefore reprocess correctly. The end closes the session: once `session_end` is stored, events with `seq >=` its seq, or reusing a stored seq, are skipped silently (counted as `duplicates`, never 400); the same cut applies to events after the end inside one batch. Version, option order, position and display index come from `sessions.snapshot`, not from the client. The first `answer_submitted` per question wins and nothing after it changes that answer. In a closed session `option_selected`, `answer_submitted` and `help_opened` are also skipped for any question that already has a stored `answer_submitted`, whatever their seq. Accepted residual: a crafted client that leaves seq gaps can still fill a never-answered question after seeing the result, because genuine late batches must be accepted.

`recompute` deletes and rewrites derived rows of that version only. Preview and recompute both call `recomputeAll`, so counts match. Counts = all signals by kind (not capped).

Seed: `generate(seed): {master, events, feedback, rules}` with seeded PRNG (mulberry32), fixed base date ending 2026-12-14, no `Date.now`/`Math.random`. Fixed ids: `stu_raka`..., `mentor_rina`, `author_demo`, `admin_demo`, demo student `stu_raka`, demo exam `ex_frac_1`. 24 students + 2 fixture (article pair, in cohort, excluded from map/counts). 150 seed sessions, 50 sittings per exam: 6 per student plus a third sitting for Raka (pecahan), Dinda (negatif), Bima (pecahan), Sari (linear), Tio (linear), Nadia (negatif). Fajar's linear sessions are partial, 3 answers in total. Per-student ability must correlate across items (else false negative discrimination). Test asserts persona results, every persona card inside `selectQueue`, and both planted D5.

## 6. API contract

### Auth
Cookie `lde_session` = base64url(payload `{userId,role,exp}`).HMAC-SHA256 (WebCrypto), httpOnly, sameSite=lax, 24 h. Proxy redirects `/student|/mentor|/author|/admin` with wrong/no/tampered cookie to `/demo?denied=1`. Every query/action re-checks role and ownership. Queries redirect on no session and return `null` for not found/not owned (page calls `notFound()`).

```ts
// shared/auth
export function getSession(): Promise<{userId:string;role:Role;displayName:string;isGuest:boolean}|null>;
export function requireRole(role:Role): Promise<{userId:string;role:Role}>;
// shared/auth/actions.ts
export function pickRole(role:Role, redirectTo?:string): Promise<never>; // sets cookie, redirects (default role home)
export function signOut(): Promise<never>;
```

### Route handlers
| Method, path | Input | 200 | Errors |
|---|---|---|---|
| POST /api/events | `{events}` (also via sendBeacon, `application/json` Blob) | `{accepted,duplicates}` | 400 invalid/>50, 401, 403 foreign session or studentId |
| GET /api/mentor/feed?since=ISO | | `FeedResponse` | 401/403 |
| POST /api/cron/recompute | header `x-cron-secret` | `{sessions,signals,ms}` | 401 |
| POST /api/demo/reset | | `{ms,seed:42}` | 403 unless `DEMO_MODE=true` |

### student (`requireRole('student')`)
```ts
// server/queries.ts
getStudentHome(): Promise<StudentHome>;
getSessionView(sessionId:string): Promise<SessionView|null>;
getSessionResult(sessionId:string): Promise<SessionResult|'not_ended'|null>;
getMyData(): Promise<MyData>;
// actions.ts
startSession(examId:string): Promise<ActionResult<SessionView>>;
respondToFlag(flagId:string, text:string, reason?:ResponseReason): Promise<ActionResult<{id:string}>>; // text <= 500
// actions.ts (student, own sessions only; not_found for someone else's, forbidden for other roles)
getSessionResume(sessionId:string): Promise<ActionResult<SessionResume>>;
type SessionResume =
  | { ended:false; sessionId:string; questions:SessionView['questions']; answeredIds:string[];
      currentIndex:number;   // last question shown/revisited; the next unanswered one if that is answered
      lastSeq:number; lastMonoMs:number;
      secondsLeft:number;    // server deadline (startedAt + timeLimitSec) minus now, never paused
      serverNow:string }
  | { ended:true; reason:EndReason };
// types: features/student/types.ts. action: features/student/actions.ts
// types.ts
type ResponseReason='tidak_menebak'|'salah_klik'|'label_tidak_tepat'|'lainnya';
type TopicMap={topicId:string;name:string;subtopics:{id:string;name:string;segment:Segment}[]}[];
type TopError={code:string;label:string;explanation:string;count:number;
  examples:{questionText:string;chosen:string;correct:string}[]}|null; // max 2, ended sessions only
type StudentHome={name:string;isGuest:boolean;
  next:{examId:string;title:string;reason:string}|null; lastSessionId:string|null;
  exams:{examId:string;title:string;questionCount:number;timeLimitSec:number;timesDone:number}[];
  topicMap:TopicMap; trend:{topicId:string;name:string;points:{week:string;spt:number}[]}[]; // 4 weeks
  topError:TopError};
type SessionView={sessionId:string;studentId:string;examId:string;title:string;mode:'latihan';
  timeLimitSec:number;startedAt:string;endedAt:string|null;nextSeq:number;
  questions:{questionId:string;version:number;position:number;text:string;hint:string;
    options:{id:string;text:string}[] /*already in display order*/}[];
  answeredIds:string[]};
type SessionResult={sessionId:string;title:string;endedAt:string;durationSec:number;correct:number;total:number;
  answers:{position:number;isCorrect:boolean|null;activeSec:number|null}[];
  feedback:[good:string,improve:string,next:string];
  topError:TopError;topicMap:TopicMap;retryExamId:string};
type MyData={pseudonym:string;eventCounts:{type:ClientEvent['type'];count:number}[];
  sessions:{sessionId:string;endedAt:string|null;examTitle:string;durationSec:number|null;endReason:EndReason|null;events:number}[];
  visibility:{who:string;what:string}[];
  labels:{flagId:string;topicName:string;text:string;basis:string;response:{text:string;createdAt:string}|null}[]};
```
No student DTO carries kinds, thresholds, SPT segment rules, or keys for unended sessions.

Client duties (FE): `startSession` -> navigate `/student/session/{id}`; the tracker emits all events including `session_start` (seq from `nextSeq`, starting 1); buffers memory + IndexedDB; flush every 5 s or 20 events, batches <= 50, one in flight, delete only after 200; sendBeacon on `pagehide`. Only the explicit exit button (`ditinggalkan`) and finishing end a session; `pagehide`, reload or closing the tab do **not** (they only flush events), so the student can continue; timer 0 => `waktu_habis`; finish => `selesai`, await flush, go to `/student/sessions/{id}`. Ended session page redirects there.

### mentor (`requireRole('mentor')`, cohort-scoped)
```ts
getMentorQueue(f?:{kind?:SignalKind;topicId?:string}): Promise<MentorQueue>;
getSignalDetail(signalId:string): Promise<SignalDetail|null>;
getStudentDetail(studentId:string): Promise<StudentDetail|null>;
getClassMap(): Promise<ClassMap>;
getGroups(): Promise<Group[]>;
getFamilyIndex(): Promise<{studentId:string;name:string;status:'none'|'approved'|'read'}[]>;
getFamilyDraft(studentId:string): Promise<FamilyDraft|null>;
// actions.ts
reviewSignal(signalId:string, verdict:Verdict, note?:string): Promise<ActionResult<{feedbackId:string}>>;
undoReview(signalId:string): Promise<ActionResult<null>>;
markGroupDone(topicId:string, misconceptionCode:string): Promise<ActionResult<{count:number}>>;
approveFamilySummary(studentId:string, text:string): Promise<ActionResult<{token:string;url:string;expiresAt:string}>>; // banned term => invalid
// types.ts
type SignalCard={id:string;studentId:string;studentName:string;topicId:string;topicName:string;kind:SignalKind;
  finding:string;evidence:string;action:string;howToCheck:string;confidence:Confidence;priority:number;
  isGuest:boolean;live:boolean;updatedAt:string;response:{text:string;createdAt:string}|null;
  decision:{verdict:Verdict;note:string|null;at:string}|null};
type MentorQueue={now:string;cards:SignalCard[];decidedToday:SignalCard[];dailyCap:number;
  insufficient:{studentId:string;name:string;topicName:string;answers:number}[];
  noSignalNotes:{studentId:string;name:string;text:string}[]; // productive D2
  topics:{id:string;name:string}[];compareIds:[string,string]};
type FeedResponse={now:string;changed:boolean;queue:MentorQueue|null;newIds:string[]};
type AnswerTrail={answerId:string;position:number;questionId:string;questionText:string;isCorrect:boolean;
  chosen:string;correct:string;activeSec:number;changes:number;disrupted:boolean;misconceptionCode:string|null;
  selections:{atSec:number;optionText:string;displayIndex:number}[];submittedAtSec:number;helpAtSec:number[]};
type SessionTrail={sessionId:string;examTitle:string;endedAt:string;answers:AnswerTrail[]};
type SignalDetail={card:SignalCard;segment:Segment;spt:number|null;ruleLabel:string;ruleVersionId:string;
  evidence:(AnswerTrail&{sessionId:string;endedAt:string})[];
  explain:{checks:{label:string;value:string;threshold:string;met:boolean}[];
    spt:{a:number;k:number;s:number;p:number;b:number;weights:number[];value:number;answers:number};
    nEff:number;sessions:number;
    priority:{weight:number;gap:number;fConfidence:number;fUrgency:number;value:number}}};
type StudentDetail={studentId:string;name:string;sessionCount:number;answerCount:number;lastAt:string|null;
  trend:{topicId:string;name:string;points:{sessionId:string;at:string;spt:number}[]}[];
  sessions:SessionTrail[]; signals:SignalCard[]; history:{kind:SignalKind;topicName:string;verdict:Verdict;note:string|null;at:string}[]};
type ClassMap={columns:{subtopicId:string;name:string;topicName:string}[];
  rows:{studentId:string;name:string;cells:{segment:Segment;flags:SignalKind[]}[]}[]};
type Group={topicId:string;topicName:string;code:string;label:string;example:string;wrongAnswers:number;
  members:{studentId:string;name:string}[];activity:string;howToCheck:string;done:boolean};
type FamilyDraft={studentId:string;studentName:string;guardianName:string;weekOf:string;draft:string;
  sources:string[];approved:{text:string;url:string;expiresAt:string;readAt:string|null}|null};
```
`/mentor/family/[studentId]` preview and `/family/[token]` both use `shared/ui/FamilySummaryCard`. Article pair: `/mentor/students/{a}?compare={b}` (page calls `getStudentDetail` twice). Feed poll every 3 s; `changed` = any cohort signal/feedback/response newer than `since`.

### family (no login)
```ts
getFamilySummary(token:string): Promise<{childName:string;mentorName:string;weekOf:string;text:string;expiresAt:string;readAt:string|null}|null>; // null if unknown/expired/unapproved
markRead(token:string): Promise<ActionResult<null>>;
```

### author (`requireRole('author')`; no student identity in any DTO)
```ts
getQuestionBank(f?:{status?:QuestionStatus;topicId?:string}): Promise<QuestionBank>;
getQuestion(id:string): Promise<QuestionDetail|null>;
getQuestionFormOptions(): Promise<FormOptions>;
getExamBuilder(examId?:string): Promise<ExamBuilder>;
saveQuestion(input:SaveQuestionInput): Promise<ActionResult<{id:string;version:number}>>;
setQuestionStatus(id:string,status:QuestionStatus): Promise<ActionResult<null>>;
saveExam(input:{examId:string;timeLimitSec:number;questionIds:string[]}): Promise<ActionResult<null>>; // order = array order; only aktif|kalibrasi, same topic
type Level=1|2|3;
type SaveQuestionInput={id?:string;text:string;hint:string;explanation:string;subtopicId:string;difficulty:Level;
  expectedSec:number;options:{text:string;isCorrect:boolean;misconceptionId:string|null}[]}; // 2..5, exactly one correct, wrong need tag
type Finding={code:D5Code;message:string};
type QuestionRow={id:string;version:number;text:string;topicName:string;subtopicName:string;status:QuestionStatus;
  difficultyAuthor:Level;difficultyReal:Level|null;discrimination:number|null;n:number;findings:Finding[]};
type QuestionBank={total:number;statusCounts:Record<QuestionStatus,number>;topics:{id:string;name:string}[];rows:QuestionRow[]};
type QuestionDetail={row:QuestionRow;input:SaveQuestionInput;wordCount:number;readingSec:number;
  stats:{pCorrect:number;discrimination:number|null;medianSec:number;expectedRatio:number;wrongCount:number;
    distractors:{text:string;code:string;share:number}[];trapShare:number;
    checks:{code:D5Code;pass:boolean;value:string}[]}|null}; // null below 30
type FormOptions={subtopics:{id:string;name:string;topicId:string;topicName:string}[];
  misconceptions:{id:string;topicId:string;code:string;label:string}[]};
type ExamQ={questionId:string;text:string;subtopicName:string;difficulty:Level;flagged:boolean};
type ExamBuilder={exams:{id:string;title:string}[];examId:string;timeLimitSec:number;questions:ExamQ[];available:ExamQ[]};
```

### admin (`requireRole('admin')`; aggregates only)
```ts
getAdminOverview(): Promise<AdminOverview>;
getRuleVersions(): Promise<{id:string;label:string;note:string;createdAt:string;active:boolean;config:RuleConfig;signalCounts:Record<SignalKind,number>|null}[]>;
previewRuleVersion(config:RuleConfig): Promise<ActionResult<{rows:{kind:SignalKind;current:number;draft:number;delta:number}[]}>>;
createRuleVersion(config:RuleConfig,note:string): Promise<ActionResult<{id:string;label:string}>>;
recomputeNow(ruleVersionId:string): Promise<ActionResult<{sessions:number;signals:number;ms:number}>>;
type AdminOverview={students:number;sessions:number;guestSessions:number;ruleLabel:string;computedAt:string;
  segments:{subtopicId:string;name:string;counts:Record<Segment,number>}[];
  agreement:{overall:{agree:number;total:number};byKind:{kind:SignalKind;agree:number;disagree:number;wrongLabel:number}[]};
  bank:{statusCounts:Record<QuestionStatus,number>;calibrating:number};
  d5:{questionId:string;findings:{code:D5Code;message:string}[]}[];
  usage:{sessionsEnded:number;sessionsStarted:number;medianDurationSec:number;signals:number;familyApproved:number}};
```

### demo
```ts
getDemoState(): Promise<{demoMode:boolean;seed:42;students:number;guestSessionsToday:number;ruleLabel:string}>;
getTryInfo(): Promise<{examId:string;title:string;questionCount:number;timeLimitSec:number;subtopicCount:number}>;
startGuest(): Promise<ActionResult<{examId:string}>>; // purges >24h guests, creates guest in demo cohort, sets student cookie
```
`app/try` passes `startSession` (student) as a prop to the demo feature's button: `startGuest()` then `startSession(examId)`. Reset button calls `POST /api/demo/reset`. QR = `${APP_BASE_URL}/try` rendered server-side. "Lompat ke langkah" = `shared/ui/JumpToStep` calling `pickRole(role, path)`. "data demo" badge in root layout.

## 7. Build order (one commit per stage; BE and FE parallel after step 0)

| Stage | BE | FE |
|---|---|---|
| 1 foundation | step 0; db schema + migration; auth, proxy; depcruise | tokens, layouts, `shared/ui` (SegmentBadge x2 vocab, ConfidenceTag, DemoBadge, RoleNav), `/demo` |
| 2 engine | engine + config + Vitest (thresholds, persona fixtures) | SignalCard, WhyDrawer, AnswerTimeline, ClassHeatmap from fixtures |
| 3 seed | seed, `recompute`, persona + determinism tests | fixtures aligned to DTOs |
| 4 student | student queries/actions, `/api/events`, pipeline | tracker, session, EventLogPanel, home, feedback, me/data |
| 5 mentor, family | mentor, family, `/api/mentor/feed` | 6 mentor screens, family view |
| 6 author, admin | author, admin, cron | author screens, admin, rules |
| 7 demo ready | demo feature, reset, guest cleanup, README, GitHub push (check `git ls-files` has no `docs/_ref`) | landing, try, QR, JumpToStep, Playwright |

## 8. Alternatives considered
- Drizzle schema per feature: rejected, cross-feature FKs would force cross imports.
- `eslint-plugin-boundaries` / `no-restricted-paths`: dependency-cruiser expresses "same feature only" in one rule.
- `neon-http`: no interactive transactions.
- Postgres functions for ingest: not needed; `FOR UPDATE` suffices.
- Queue/background processing: synchronous is simpler and meets 5 s.
- Mock data layer for no-DB work: PGlite runs the real queries instead.

## 9. Additions beyond PRD (need PM ack)
"worse" = SPT lower than at decision time; slow segment without D3 flag still gives a D3 card; `kalibrasi` also excluded from D4; `disruptedFactor`, `reliabilityFast`, `segments` added to config so no threshold is hard-coded.

## 10. Implementation notes (backend)

- `getDb()` returns `Promise<Db>`: the PGlite path migrates before first use. `LDE_DB=pglite-memory` is the in-memory variant used by integration tests.
- A `D1_VERIFY` flag suppresses `D1` for the same student and topic: mostly-correct fast answers are not guessing.
- `processSession` returns all of the student's answers (a new session moves their median ratio), and the pipeline refreshes item statistics before scoring against them.
- `POST /api/demo/reset` also refuses cross-site requests. `GET /api/mentor/feed` returns 400 for a bad `since`.
- An open `D1_VERIFY` card and flag are kept when the same rule version is reprocessed, until the mentor decides. A new rule version starts from its own detections, so preview counts still match.
- `MyData.labels[].flagId` is an opaque keyed hash of the flag id.
- Guest cleanup rebuilds `item_stats` for every rule version in the same transaction.
- Feed `newIds` includes cards with evidence newer than `since`.
- Added scripts: `scripts/migrate.ts` (`pnpm db:migrate`), `pnpm check`.
- Sessions end only by the exit button or finishing. The deadline is server-side (`startedAt + timeLimitSec`). `closeStaleSessions()` (`shared/pipeline`) closes open sessions past the deadline (`waktu_habis`) or silent for 30 minutes (`ditinggalkan`) by inserting a `session_end` with the reserved seq 2000000000 (so it cannot hide events the client had not flushed) and processing it normally; each session is row-locked and rechecked, so concurrent calls close it once. It runs from `startSession`, `getSessionResume`, `getStudentHome` and other student queries, `getMentorQueue` and the mentor feed. Index `sessions_ended_at` (migration 0001) keeps the check to one query. After a server close a late client `session_end` is ignored; late lower-seq events still count.
- Resume contract for the client: continue `seq` from `lastSeq + 1`. Continue `monoMs` as a running clock through the gap: first monoMs after resume = `lastMonoMs` + wall-clock gap, then emit `focus_lost` and `focus_regained{awayMs = gap}` on the current question. The engine subtracts `awayMs` from the clock (floored at 0), so a gap not added to monoMs would be subtracted twice and read as 0 s.
- Residuals: an idle session is only closed when some request calls `closeStaleSessions`; a student who never returns and no one visits stays open until then. A session left open for under 30 minutes keeps its mentor card absent until it ends.
- Deadline at ingest: after the session row lock, a session past `startedAt + timeLimitSec + 30 s` is closed (`waktu_habis`) before the batch is read. For every session, `question_shown`, `option_selected`, `answer_submitted`, `help_opened`, `question_skipped`, `question_revisited` and focus events with `min(clientTs, serverNow) > deadline + 30 s` are dropped silently (`duplicates`). Events inside the window arriving after a server close are accepted and the session is reprocessed; first-submit-wins and the answered-question drop still hold. A client clock more than 30 s ahead can lose its last events.
- `SessionResult.endReason` (`EndReason`) tells the feedback page how the session ended.
