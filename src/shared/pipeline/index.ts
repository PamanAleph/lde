/** load -> engine -> write. Server only, but also run by scripts, so no `server-only` import here. */
import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { ulid } from "ulid";
import type { RuleConfig } from "@/shared/config";
import { getDb, type Db } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { SignalKind } from "@/shared/domain";
import {
  computeItemStats,
  processSession,
  recomputeAll,
  signalStatus,
  type EngineConfig,
  type EngineQuestion,
  type Flag,
  type Signal,
  type StoredEvent,
} from "@/shared/engine";
import type { ClientEvent } from "@/shared/events";
import { generate } from "@/shared/seed";
import { toEngineQuestions } from "./questions";

export class PipelineError extends Error {
  constructor(
    public code: "forbidden" | "invalid",
    message: string,
  ) {
    super(message);
  }
}

async function insertMany<T extends Parameters<Db["insert"]>[0]>(db: Db, table: T, rows: T["$inferInsert"][]) {
  for (let i = 0; i < rows.length; i += 500) await db.insert(table).values(rows.slice(i, i + 500) as never);
}

export async function activeRuleVersion(db?: Db) {
  const rows = await (db ?? (await getDb()))
    .select()
    .from(t.ruleVersions)
    .where(isNotNull(t.ruleVersions.activatedAt));
  const active = rows.sort((a, b) => b.activatedAt!.localeCompare(a.activatedAt!))[0];
  if (!active) throw new Error("No active rule version. Run `pnpm seed --seed 42`.");
  return active;
}

const configOf = (v: { id: string; config: RuleConfig }): EngineConfig => ({ ruleVersionId: v.id, rules: v.config });

/** Every question version with its topic and tagged options. */
export async function loadQuestions(db: Db): Promise<EngineQuestion[]> {
  // One at a time: a transaction has a single connection.
  const questions = await db.select().from(t.questions);
  const options = await db.select().from(t.options);
  const misconceptions = await db.select().from(t.misconceptions);
  const topics = await db.select().from(t.topics);
  return toEngineQuestions({ questions, options, misconceptions, topics });
}

export const toStoredEvent = (row: typeof t.events.$inferSelect) => row as unknown as StoredEvent;

async function loadInput(db: Db) {
  const events = await db
    .select({ event: t.events, source: t.sessions.source })
    .from(t.events)
    .innerJoin(t.sessions, eq(t.events.sessionId, t.sessions.id))
    .where(isNotNull(t.sessions.endedAt));
  const fixtures = await db.select({ id: t.users.id }).from(t.users).where(eq(t.users.kind, "fixture"));
  return {
    events: events.map((e) => toStoredEvent(e.event)),
    liveSessions: new Set(events.filter((e) => e.source === "live").map((e) => e.event.sessionId)),
    fixtureStudentIds: fixtures.map((f) => f.id),
    questions: await loadQuestions(db),
  };
}

async function newestFeedback(db: Db) {
  const rows = await db.select().from(t.signalFeedback).where(isNull(t.signalFeedback.revokedAt));
  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return new Map(rows.map((f) => [f.matchKey, f]));
}

const content = (s: Signal | typeof t.signals.$inferSelect) =>
  [s.finding, s.evidence, s.action, s.howToCheck, s.confidence, s.priority.toFixed(3)].join("|");

/** Adds what the pure engine cannot know: live pinning, feedback status and stable timestamps. */
function finishSignals(
  signals: Signal[],
  liveTopics: Set<string>,
  previous: (typeof t.signals.$inferSelect)[],
  feedback: Awaited<ReturnType<typeof newestFeedback>>,
  rules: RuleConfig,
  writtenAt: string | null,
): Signal[] {
  const before = new Map(previous.map((s) => [s.id, s]));
  return signals.map((s) => {
    const old = before.get(s.id);
    const same = old && content(old) === content(s);
    return {
      ...s,
      live: liveTopics.has(`${s.studentId}:${s.topicId}`),
      status: signalStatus(s, feedback.get(s.matchKey) ?? null, rules),
      createdAt: old?.createdAt ?? writtenAt ?? s.createdAt,
      updatedAt: same ? old.updatedAt : (writtenAt ?? s.updatedAt),
    };
  });
}

/**
 * "Perlu dicek mentor" stays until the mentor decides, even when later answers no longer trigger it.
 * Keeps the open card and its flag from the previous write of the same rule version.
 */
function keepOpenVerify(
  result: { signals: Signal[]; flags: Flag[] },
  previousSignals: Signal[],
  previousFlags: Flag[],
  perStudent: number,
): { signals: Signal[]; flags: Flag[] } {
  const raised = new Set(result.signals.map((s) => s.matchKey));
  const kept = previousSignals.filter((s) => s.kind === "D1_VERIFY" && s.status === "open" && !raised.has(s.matchKey));
  if (!kept.length) return result;
  const flagged = new Set(result.flags.map((f) => f.matchKey));
  const keys = new Set(kept.map((s) => s.matchKey));
  const count = new Map<string, number>();
  const signals = [...result.signals, ...kept]
    .sort((a, b) => Number(b.kind === "D1_VERIFY") - Number(a.kind === "D1_VERIFY") || b.priority - a.priority)
    .filter((s) => {
      const n = (count.get(s.studentId) ?? 0) + 1;
      count.set(s.studentId, n);
      return n <= perStudent;
    });
  return {
    signals,
    flags: [...result.flags, ...previousFlags.filter((f) => keys.has(f.matchKey) && !flagged.has(f.matchKey))],
  };
}

/** Rebuilds every derived table of one rule version from the events. Does not activate. */
async function rebuild(tx: Db, ruleVersionId: string) {
  const [version] = await tx.select().from(t.ruleVersions).where(eq(t.ruleVersions.id, ruleVersionId));
  if (!version) throw new PipelineError("invalid", "Versi aturan tidak ditemukan");
  const config = configOf(version);
  const input = await loadInput(tx);
  const result = recomputeAll({ ...input, config });
  const liveTopics = new Set(
    result.answers.filter((a) => input.liveSessions.has(a.sessionId)).map((a) => `${a.studentId}:${a.topicId}`),
  );
  const previous = await tx.select().from(t.signals).where(eq(t.signals.ruleVersionId, ruleVersionId));
  const finished = finishSignals(result.signals, liveTopics, previous, await newestFeedback(tx), version.config, null);
  const { signals, flags } = keepOpenVerify(
    { signals: finished, flags: result.flags },
    previous,
    await tx.select().from(t.flags).where(eq(t.flags.ruleVersionId, ruleVersionId)),
    version.config.limits.perStudent,
  );
  for (const table of [t.answerFeatures, t.topicScores, t.flags, t.signals, t.itemStats]) {
    await tx.delete(table).where(eq(table.ruleVersionId, ruleVersionId));
  }
  await insertMany(tx, t.answerFeatures, result.answers);
  await insertMany(tx, t.topicScores, result.topicScores);
  await insertMany(tx, t.flags, flags);
  await insertMany(tx, t.signals, signals);
  await insertMany(tx, t.itemStats, result.itemStats);
  return { sessions: new Set(input.events.map((e) => e.sessionId)).size, signals: signals.length };
}

const lockCohorts = (tx: Db) => tx.select().from(t.cohorts).for("update");

/** Recomputes a rule version and makes it the active one. */
export async function recompute(ruleVersionId: string): Promise<{ sessions: number; signals: number; ms: number }> {
  const started = performance.now();
  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    await lockCohorts(tx);
    const counts = await rebuild(tx, ruleVersionId);
    await tx
      .update(t.ruleVersions)
      .set({ activatedAt: new Date().toISOString() })
      .where(eq(t.ruleVersions.id, ruleVersionId));
    return counts;
  });
  return { ...result, ms: Math.round(performance.now() - started) };
}

/** Signal counts per kind if `rules` were applied to all events. No writes. */
export async function previewCounts(rules: RuleConfig): Promise<Record<SignalKind, number>> {
  const input = await loadInput(await getDb());
  const { signals } = recomputeAll({ ...input, config: { ruleVersionId: "preview", rules } });
  const counts: Record<SignalKind, number> = { D1: 0, D1_VERIFY: 0, D2: 0, D3: 0, D4: 0, WEAK: 0 };
  for (const s of signals) counts[s.kind]++;
  return counts;
}

/** Scores one student again after `sessionId` ended. Runs inside the ingest transaction. */
async function processEnded(tx: Db, studentId: string, sessionIds: string[]) {
  const version = await activeRuleVersion(tx);
  const config = configOf(version);
  const rv = version.id;
  const questions = await loadQuestions(tx);
  const eventRows = await tx.select().from(t.events).where(inArray(t.events.sessionId, sessionIds));
  const fixtureIds = new Set(
    (await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.kind, "fixture"))).map((u) => u.id),
  );

  for (const sessionId of sessionIds) {
    const events = eventRows.filter((e) => e.sessionId === sessionId).map(toStoredEvent);
    const all = await tx.select().from(t.answerFeatures).where(eq(t.answerFeatures.ruleVersionId, rv));
    const history = all.filter((a) => a.studentId === studentId);
    const storedStats = await tx.select().from(t.itemStats).where(eq(t.itemStats.ruleVersionId, rv));
    const run = (itemStats: typeof storedStats) =>
      processSession({ events, questions, history, itemStats, config });

    // Item medians include this session, so refresh them first and score against the fresh values.
    const draft = run(storedStats);
    const touched = new Set(
      draft.answers.filter((a) => a.sessionId === sessionId).map((a) => `${a.questionId}@${a.questionVersion}`),
    );
    const others = all.filter((a) => a.studentId !== studentId && !fixtureIds.has(a.studentId));
    const fresh = computeItemStats([...others, ...draft.answers], questions, config).filter((s) =>
      touched.has(`${s.questionId}@${s.questionVersion}`),
    );
    const merged = new Map(storedStats.map((s) => [`${s.questionId}@${s.questionVersion}`, s]));
    for (const s of fresh) merged.set(`${s.questionId}@${s.questionVersion}`, s);
    const result = run([...merged.values()]);

    const live = await tx
      .select({ id: t.sessions.id })
      .from(t.sessions)
      .where(and(eq(t.sessions.studentId, studentId), eq(t.sessions.source, "live")));
    const liveIds = new Set(live.map((s) => s.id));
    const liveTopics = new Set(
      result.answers.filter((a) => liveIds.has(a.sessionId)).map((a) => `${studentId}:${a.topicId}`),
    );
    const mine = and(eq(t.signals.studentId, studentId), eq(t.signals.ruleVersionId, rv));
    const previous = await tx.select().from(t.signals).where(mine);
    const finished = finishSignals(
      result.signals,
      liveTopics,
      previous,
      await newestFeedback(tx),
      version.config,
      new Date().toISOString(),
    );
    const { signals, flags } = keepOpenVerify(
      { signals: finished, flags: result.flags },
      previous,
      await tx
        .select()
        .from(t.flags)
        .where(and(eq(t.flags.studentId, studentId), eq(t.flags.ruleVersionId, rv))),
      version.config.limits.perStudent,
    );

    for (const table of [t.answerFeatures, t.topicScores, t.flags, t.signals]) {
      await tx.delete(table).where(and(eq(table.studentId, studentId), eq(table.ruleVersionId, rv)));
    }
    await insertMany(tx, t.answerFeatures, result.answers);
    await insertMany(tx, t.topicScores, result.topicScores);
    await insertMany(tx, t.flags, flags);
    await insertMany(tx, t.signals, signals);
    for (const s of fresh) {
      await tx
        .delete(t.itemStats)
        .where(
          and(
            eq(t.itemStats.ruleVersionId, rv),
            eq(t.itemStats.questionId, s.questionId),
            eq(t.itemStats.questionVersion, s.questionVersion),
          ),
        );
    }
    await insertMany(tx, t.itemStats, fresh);
  }
}

/**
 * Once a session has ended its result (and the keys behind it) is visible, so nothing may be added
 * after the end. Skips, without an error, events at or past the end's seq and, when the end is
 * already stored, events reusing a stored seq, plus any new choice or help for a question whose
 * answer is stored (a seq below the original would otherwise win). Other missing events still arrive
 * late, until the deadline plus a 30 s grace. A server-written end uses a reserved high seq, so it
 * does not hide the events the client had not flushed yet.
 */
async function withoutStale(
  tx: Db,
  sessions: Map<string, typeof t.sessions.$inferSelect>,
  events: ClientEvent[],
  now: number,
): Promise<ClientEvent[]> {
  const sessionIds = [...sessions.keys()];
  // Nothing that happened after the deadline counts. The client clock is capped by ours.
  const onTime = (e: ClientEvent) => {
    if (e.type === "session_start" || e.type === "session_end") return true;
    const s = sessions.get(e.sessionId)!;
    const deadline = Date.parse(s.startedAt) + s.timeLimitSec * 1000;
    return Math.min(Date.parse(e.clientTs), now) <= deadline + GRACE_MS;
  };
  events = events.filter(onTime);
  const stored = await tx
    .select({ sessionId: t.events.sessionId, seq: t.events.seq, type: t.events.type, payload: t.events.payload })
    .from(t.events)
    .where(inArray(t.events.sessionId, sessionIds));
  const keep = new Set<ClientEvent>();
  for (const id of sessionIds) {
    const own = stored.filter((e) => e.sessionId === id);
    const batch = events.filter((e) => e.sessionId === id).sort((a, b) => a.seq - b.seq);
    const storedEnds = own.filter((e) => e.type === "session_end").map((e) => e.seq);
    const closed = storedEnds.length > 0;
    const batchEnd = batch.find((e) => e.type === "session_end");
    const endSeq = closed ? Math.min(...storedEnds) : (batchEnd?.seq ?? Infinity);
    const taken = new Set(closed ? own.map((e) => e.seq) : []);
    const answered = new Set(
      closed ? own.filter((e) => e.type === "answer_submitted").map((e) => e.payload.questionId) : [],
    );
    for (const e of batch) {
      // A session that is closed keeps the end it has, including one written by the server.
      if (closed && e.type === "session_end") continue;
      const rewrites = e.type === "option_selected" || e.type === "answer_submitted" || e.type === "help_opened";
      if (rewrites && answered.has(e.payload.questionId)) continue;
      if (!closed && e === batchEnd) keep.add(e);
      else if (e.seq < endSeq && !taken.has(e.seq)) {
        keep.add(e);
        if (closed) taken.add(e.seq);
      }
    }
  }
  return events.filter((e) => keep.has(e));
}

/** The session snapshot, not the client, says which version, order and position were shown. */
function trustedPayload(
  e: ClientEvent,
  session: typeof t.sessions.$inferSelect,
  correct: Map<string, boolean>,
): Record<string, unknown> {
  if (e.type === "session_start") {
    return { ...e.payload, examId: session.examId, mode: session.mode, timeLimitSec: session.timeLimitSec };
  }
  if (e.type === "session_end") return e.payload;
  const index = session.snapshot.findIndex((q) => q.questionId === e.payload.questionId);
  const item = session.snapshot[index];
  if (!item) throw new PipelineError("invalid", "Soal tidak ada pada sesi ini");
  if (e.type === "question_shown") {
    return { ...e.payload, questionVersion: item.version, optionOrder: item.optionOrder, position: index + 1 };
  }
  if (e.type !== "option_selected" && e.type !== "answer_submitted") return e.payload;
  const displayIndex = item.optionOrder.indexOf(e.payload.optionId);
  if (displayIndex < 0) throw new PipelineError("invalid", "Jawaban tidak ada pada sesi ini");
  return e.type === "option_selected"
    ? { ...e.payload, displayIndex }
    : { ...e.payload, isCorrect: correct.get(e.payload.optionId) === true };
}

/**
 * Stores a batch for one student and processes sessions that have ended. Repeated eventIds are
 * ignored, and a batch with nothing new changes nothing.
 */
export async function ingestEvents(
  studentId: string,
  events: ClientEvent[],
): Promise<{ accepted: number; duplicates: number }> {
  if (events.some((e) => e.studentId !== studentId)) {
    throw new PipelineError("forbidden", "studentId tidak cocok");
  }
  const db = await getDb();
  return db.transaction(async (tx) => {
    const ids = [...new Set(events.map((e) => e.sessionId))].sort();
    const sessions = await tx.select().from(t.sessions).where(inArray(t.sessions.id, ids)).for("update");
    if (sessions.length !== ids.length || sessions.some((s) => s.studentId !== studentId)) {
      throw new PipelineError("forbidden", "Sesi bukan milik siswa ini");
    }
    const now = new Date();
    // A session past deadline + grace is over, whoever is still sending.
    let overdue = false;
    for (const s of sessions) {
      const deadline = Date.parse(s.startedAt) + s.timeLimitSec * 1000;
      if (!s.endedAt && now.getTime() > deadline + GRACE_MS) {
        overdue = (await closeSession(tx, s.id, "waktu_habis", deadline, now)) || overdue;
      }
    }
    const current = overdue ? await tx.select().from(t.sessions).where(inArray(t.sessions.id, ids)) : sessions;
    const byId = new Map(current.map((s) => [s.id, s]));

    const fresh = await withoutStale(tx, byId, events, now.getTime());

    const optionIds = fresh.flatMap((e) => (e.type === "answer_submitted" ? [e.payload.optionId] : []));
    const options = optionIds.length ? await tx.select().from(t.options).where(inArray(t.options.id, optionIds)) : [];
    const correct = new Map(options.map((o) => [o.id, o.isCorrect]));

    const serverTs = now.toISOString();
    const rows = fresh.map((e) => ({ ...e, payload: trustedPayload(e, byId.get(e.sessionId)!, correct), serverTs }));

    const inserted = rows.length
      ? await tx.insert(t.events).values(rows).onConflictDoNothing().returning({ sessionId: t.events.sessionId })
      : [];

    const changed = [...new Set(inserted.map((r) => r.sessionId))].sort();
    if (changed.length) {
      const ends = await tx
        .select()
        .from(t.events)
        .where(and(inArray(t.events.sessionId, changed), eq(t.events.type, "session_end")));
      const ended: string[] = [];
      for (const id of changed) {
        const session = byId.get(id)!;
        const end = ends.filter((e) => e.sessionId === id).sort((a, b) => a.seq - b.seq)[0];
        if (!session.endedAt && !end) continue;
        if (!session.endedAt) {
          await tx
            .update(t.sessions)
            .set({ endedAt: end.serverTs, endReason: (end.payload as { reason: "selesai" }).reason })
            .where(eq(t.sessions.id, id));
        }
        ended.push(id);
      }
      if (ended.length) {
        await lockCohorts(tx);
        await processEnded(tx, studentId, ended);
      }
    }
    return { accepted: inserted.length, duplicates: events.length - inserted.length };
  });
}

const IDLE_MS = 30 * 60_000;

/** Sorts after any seq a client can send, so a server end never shadows events still on their way. */
export const SERVER_END_SEQ = 2_000_000_000;
/** Events stamped this long after the deadline still count (clock skew, last flush). */
export const GRACE_MS = 30_000;

/** Locks, rechecks and closes one session with a server-written end, then processes it. */
async function closeSession(
  tx: Db,
  sessionId: string,
  reason: "waktu_habis" | "ditinggalkan",
  endedAt: number,
  now: Date,
): Promise<boolean> {
  const [session] = await tx.select().from(t.sessions).where(eq(t.sessions.id, sessionId)).for("update");
  if (!session || session.endedAt) return false;
  const own = await tx.select({ mono: t.events.monoMs }).from(t.events).where(eq(t.events.sessionId, sessionId));
  const at = now.toISOString();
  await tx.insert(t.events).values({
    eventId: ulid(),
    sessionId,
    studentId: session.studentId,
    type: "session_end",
    seq: SERVER_END_SEQ,
    clientTs: at,
    monoMs: Math.max(0, ...own.map((e) => e.mono)),
    serverTs: at,
    appVersion: "server",
    payload: { reason },
  });
  await tx
    .update(t.sessions)
    .set({ endedAt: new Date(endedAt).toISOString(), endReason: reason })
    .where(eq(t.sessions.id, sessionId));
  await lockCohorts(tx);
  await processEnded(tx, session.studentId, [sessionId]);
  return true;
}

/**
 * Closes open sessions nobody will finish: past their deadline (waktu_habis) or silent for 30
 * minutes (ditinggalkan). The end is a server-written `session_end` after the highest stored seq,
 * processed like any other. Safe to call from many requests: each session is locked and rechecked.
 * Costs one query on the open sessions (indexed) when nothing is stale.
 */
export async function closeStaleSessions(now: Date = new Date()): Promise<number> {
  const db = await getDb();
  const open = await db
    .select({ id: t.sessions.id, startedAt: t.sessions.startedAt, timeLimitSec: t.sessions.timeLimitSec })
    .from(t.sessions)
    .where(isNull(t.sessions.endedAt));
  if (!open.length) return 0;

  const deadline = (s: (typeof open)[number]) => Date.parse(s.startedAt) + s.timeLimitSec * 1000;
  const live = open.filter((s) => deadline(s) > now.getTime());
  const lastSeen = new Map<string, number>();
  if (live.length) {
    const rows = await db
      .select({ id: t.events.sessionId, at: sql<string>`max(${t.events.serverTs})` })
      .from(t.events)
      .where(
        inArray(
          t.events.sessionId,
          live.map((s) => s.id),
        ),
      )
      .groupBy(t.events.sessionId);
    for (const r of rows) lastSeen.set(r.id, new Date(r.at).getTime());
  }
  type Stale = { id: string; reason: "waktu_habis" | "ditinggalkan"; endedAt: number };
  const stale = open
    .flatMap((s): Stale[] => {
      if (deadline(s) <= now.getTime()) return [{ id: s.id, reason: "waktu_habis", endedAt: deadline(s) }];
      const seen = lastSeen.get(s.id) ?? Date.parse(s.startedAt);
      return now.getTime() - seen >= IDLE_MS ? [{ id: s.id, reason: "ditinggalkan", endedAt: seen }] : [];
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  let closed = 0;
  for (const s of stale) {
    const did = await db.transaction((tx) => closeSession(tx, s.id, s.reason, s.endedAt, now));
    if (did) closed++;
  }
  return closed;
}

const ALL_TABLES = [
  "family_summaries",
  "student_responses",
  "signal_feedback",
  "signals",
  "item_stats",
  "flags",
  "topic_scores",
  "answer_features",
  "rule_versions",
  "events",
  "sessions",
  "exam_questions",
  "exams",
  "options",
  "questions",
  "misconceptions",
  "topics",
  "guardians",
  "cohort_members",
  "cohorts",
  "users",
];

/** Drops all data and loads the seed. Destructive. */
export async function resetToSeed(seed: number): Promise<{ ms: number }> {
  const started = performance.now();
  const data = generate(seed);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`truncate table ${ALL_TABLES.join(", ")}`));
    const m = data.master;
    await insertMany(tx, t.users, m.users);
    await insertMany(tx, t.cohorts, m.cohorts);
    await insertMany(tx, t.cohortMembers, m.cohortMembers);
    await insertMany(tx, t.guardians, m.guardians);
    await insertMany(tx, t.topics, m.topics);
    await insertMany(tx, t.misconceptions, m.misconceptions);
    await insertMany(tx, t.questions, m.questions);
    await insertMany(tx, t.options, m.options);
    await insertMany(tx, t.exams, m.exams);
    await insertMany(tx, t.examQuestions, m.examQuestions);
    await insertMany(tx, t.sessions, m.sessions);
    await insertMany(tx, t.events, data.events);
    await insertMany(tx, t.signalFeedback, data.feedback);
    await insertMany(tx, t.ruleVersions, data.rules);
    for (const rule of data.rules) await rebuild(tx, rule.id);
  });
  return { ms: Math.round(performance.now() - started) };
}

/** Removes guests created more than `olderThanHours` ago, with everything recorded about them. */
export async function deleteExpiredGuests(olderThanHours: number): Promise<void> {
  const db = await getDb();
  const cutoff = new Date(Date.now() - olderThanHours * 3_600_000).toISOString();
  await db.transaction(async (tx) => {
    const guests = await tx
      .select({ id: t.users.id })
      .from(t.users)
      .where(and(eq(t.users.kind, "guest"), lt(t.users.createdAt, cutoff)));
    const ids = guests.map((g) => g.id);
    if (!ids.length) return;
    await lockCohorts(tx);
    const feedbackOf = or(...ids.map((id) => sql`starts_with(${t.signalFeedback.matchKey}, ${`${id}:`})`));
    await tx.delete(t.signalFeedback).where(feedbackOf);
    for (const table of [
      t.studentResponses,
      t.familySummaries,
      t.signals,
      t.flags,
      t.topicScores,
      t.answerFeatures,
      t.events,
      t.sessions,
      t.guardians,
      t.cohortMembers,
    ]) {
      await tx.delete(table).where(inArray(table.studentId, ids));
    }
    await tx.delete(t.users).where(inArray(t.users.id, ids));
    await rebuildItemStats(tx);
  });
}

/** Recomputes item_stats of every rule version from the answers that are left. */
async function rebuildItemStats(tx: Db) {
  const questions = await loadQuestions(tx);
  const fixtures = new Set(
    (await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.kind, "fixture"))).map((u) => u.id),
  );
  for (const version of await tx.select().from(t.ruleVersions)) {
    const answers = await tx.select().from(t.answerFeatures).where(eq(t.answerFeatures.ruleVersionId, version.id));
    const stats = computeItemStats(
      answers.filter((a) => !fixtures.has(a.studentId)),
      questions,
      configOf(version),
    );
    await tx.delete(t.itemStats).where(eq(t.itemStats.ruleVersionId, version.id));
    await insertMany(tx, t.itemStats, stats);
  }
}

export const newId = (prefix: string) => `${prefix}_${ulid()}`;
