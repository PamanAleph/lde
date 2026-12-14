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
  const signals = finishSignals(
    result.signals,
    liveTopics,
    previous,
    await newestFeedback(tx),
    version.config,
    null,
  );
  for (const table of [t.answerFeatures, t.topicScores, t.flags, t.signals, t.itemStats]) {
    await tx.delete(table).where(eq(table.ruleVersionId, ruleVersionId));
  }
  await insertMany(tx, t.answerFeatures, result.answers);
  await insertMany(tx, t.topicScores, result.topicScores);
  await insertMany(tx, t.flags, result.flags);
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
    const signals = finishSignals(
      result.signals,
      liveTopics,
      await tx.select().from(t.signals).where(mine),
      await newestFeedback(tx),
      version.config,
      new Date().toISOString(),
    );

    for (const table of [t.answerFeatures, t.topicScores, t.flags, t.signals]) {
      await tx.delete(table).where(and(eq(table.studentId, studentId), eq(table.ruleVersionId, rv)));
    }
    await insertMany(tx, t.answerFeatures, result.answers);
    await insertMany(tx, t.topicScores, result.topicScores);
    await insertMany(tx, t.flags, result.flags);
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
    const byId = new Map(sessions.map((s) => [s.id, s]));

    const optionIds = events.flatMap((e) => (e.type === "answer_submitted" ? [e.payload.optionId] : []));
    const options = optionIds.length ? await tx.select().from(t.options).where(inArray(t.options.id, optionIds)) : [];
    const option = new Map(options.map((o) => [o.id, o]));

    const serverTs = new Date().toISOString();
    const rows = events.map((e) => {
      let payload: Record<string, unknown> = e.payload;
      if (e.type === "answer_submitted") {
        const item = byId.get(e.sessionId)!.snapshot.find((q) => q.questionId === e.payload.questionId);
        const chosen = option.get(e.payload.optionId);
        if (!item || !chosen || !item.optionOrder.includes(chosen.id)) {
          throw new PipelineError("invalid", "Jawaban tidak ada pada sesi ini");
        }
        payload = { ...e.payload, isCorrect: chosen.isCorrect };
      } else if ("questionId" in e.payload) {
        const qid = e.payload.questionId;
        if (!byId.get(e.sessionId)!.snapshot.some((q) => q.questionId === qid)) {
          throw new PipelineError("invalid", "Soal tidak ada pada sesi ini");
        }
      }
      return { ...e, payload, serverTs };
    });

    const inserted = await tx
      .insert(t.events)
      .values(rows)
      .onConflictDoNothing()
      .returning({ sessionId: t.events.sessionId });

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
  });
}

export const newId = (prefix: string) => `${prefix}_${ulid()}`;
