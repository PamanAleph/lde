/** Cohort-scoped reads shared by the mentor queries and actions. */
import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { extractTrail } from "@/shared/engine";
import { activeRuleVersion, toStoredEvent } from "@/shared/pipeline";
import type { AnswerTrail, Group, SignalCard } from "../types";

export type Scope = Awaited<ReturnType<typeof scopeOf>>;

/** Everything the mentor may see is filtered by `members`. */
export async function scopeOf(db: Db, mentorId: string) {
  const cohorts = await db.select().from(t.cohorts).where(eq(t.cohorts.mentorId, mentorId));
  const links = cohorts.length
    ? await db
        .select()
        .from(t.cohortMembers)
        .where(
          inArray(
            t.cohortMembers.cohortId,
            cohorts.map((c) => c.id),
          ),
        )
    : [];
  const ids = links.map((l) => l.studentId);
  const users = ids.length ? await db.select().from(t.users).where(inArray(t.users.id, ids)) : [];
  users.sort((a, b) => a.pseudonym.localeCompare(b.pseudonym));
  return {
    db,
    mentorId,
    version: await activeRuleVersion(db),
    members: new Map(users.map((u) => [u.id, u])),
    /** Without the article fixtures. */
    students: users.filter((u) => u.kind !== "fixture"),
    topics: (await db.select().from(t.topics)).sort((a, b) => a.position - b.position),
  };
}

export const topicName = (scope: Scope, id: string) => scope.topics.find((x) => x.id === id)?.name ?? id;

export async function cohortSignals(scope: Scope) {
  const rows = await scope.db.select().from(t.signals).where(eq(t.signals.ruleVersionId, scope.version.id));
  return rows.filter((s) => scope.members.has(s.studentId));
}

/** Non-revoked feedback of the cohort, oldest first. */
export async function cohortFeedback(scope: Scope) {
  const rows = await scope.db.select().from(t.signalFeedback).where(isNull(t.signalFeedback.revokedAt));
  return rows
    .filter((f) => scope.members.has(f.matchKey.split(":")[0]))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function toCards(scope: Scope, signals: (typeof t.signals.$inferSelect)[]): Promise<SignalCard[]> {
  if (!signals.length) return [];
  const responses = (await scope.db.select().from(t.studentResponses)).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const feedback = await cohortFeedback(scope);
  const latestResponse = new Map(responses.map((r) => [r.matchKey, r]));
  const latestDecision = new Map(feedback.map((f) => [f.matchKey, f]));
  return signals.map((s) => {
    const user = scope.members.get(s.studentId)!;
    const response = latestResponse.get(s.matchKey);
    const decision = s.status === "decided" ? latestDecision.get(s.matchKey) : undefined;
    return {
      id: s.id,
      studentId: s.studentId,
      studentName: user.displayName,
      topicId: s.topicId,
      topicName: topicName(scope, s.topicId),
      kind: s.kind,
      finding: s.finding,
      evidence: s.evidence,
      action: s.action,
      howToCheck: s.howToCheck,
      confidence: s.confidence,
      priority: s.priority,
      isGuest: user.kind === "guest",
      live: s.live,
      updatedAt: s.updatedAt,
      response: response ? { text: response.text, createdAt: response.createdAt } : null,
      decision: decision ? { verdict: decision.verdict, note: decision.note, at: decision.createdAt } : null,
    };
  });
}

export type Trail = AnswerTrail & { sessionId: string; endedAt: string };

/** Answer-by-answer replay of the given sessions, built from their events. */
export async function trails(scope: Scope, sessionIds: string[]): Promise<Trail[]> {
  if (!sessionIds.length) return [];
  const { db, version } = scope;
  const sessions = await db.select().from(t.sessions).where(inArray(t.sessions.id, sessionIds));
  const events = await db.select().from(t.events).where(inArray(t.events.sessionId, sessionIds));
  const features = await db
    .select()
    .from(t.answerFeatures)
    .where(and(inArray(t.answerFeatures.sessionId, sessionIds), eq(t.answerFeatures.ruleVersionId, version.id)));
  const questionIds = [...new Set(sessions.flatMap((s) => s.snapshot.map((q) => q.questionId)))];
  const questions = await db.select().from(t.questions).where(inArray(t.questions.id, questionIds));
  const options = await db.select().from(t.options).where(inArray(t.options.questionId, questionIds));
  const tags = await db.select().from(t.misconceptions);
  const option = new Map(options.map((o) => [o.id, o]));

  return sessions
    .filter((s) => s.endedAt)
    .sort((a, b) => b.endedAt!.localeCompare(a.endedAt!))
    .flatMap((session) =>
      extractTrail(events.filter((e) => e.sessionId === session.id).map(toStoredEvent)).map((r) => {
        const answerId = `${session.id}:${r.questionId}`;
        const feature = features.find((f) => f.answerId === answerId);
        const question = questions.find((q) => q.id === r.questionId && q.version === r.questionVersion)!;
        const correct = options.find(
          (o) => o.questionId === r.questionId && o.version === r.questionVersion && o.isCorrect,
        )!;
        const chosen = option.get(r.optionId)!;
        return {
          sessionId: session.id,
          endedAt: session.endedAt!,
          answerId,
          position: r.position,
          questionId: r.questionId,
          questionText: question.text,
          isCorrect: r.isCorrect,
          chosen: chosen.text,
          correct: correct.text,
          activeSec: feature?.activeSec ?? r.activeSec,
          changes: r.changes,
          disrupted: feature?.disrupted ?? false,
          misconceptionCode: r.isCorrect ? null : (tags.find((m) => m.id === chosen.misconceptionId)?.code ?? null),
          selections: r.selections.map((s) => ({
            atSec: s.atSec,
            optionText: option.get(s.optionId)?.text ?? "",
            displayIndex: s.displayIndex,
          })),
          submittedAtSec: r.submittedAtSec,
          helpAtSec: r.helpAtSec,
        };
      }),
    );
}

/** Students sharing a D4 tag with confidence perkiraan or tinggi, two or more. */
export async function groupsOf(scope: Scope): Promise<Group[]> {
  const { db, version } = scope;
  const flags = (
    await db
      .select()
      .from(t.flags)
      .where(and(eq(t.flags.ruleVersionId, version.id), eq(t.flags.kind, "D4")))
  ).filter((f) => scope.members.get(f.studentId)?.kind !== "fixture" && scope.members.has(f.studentId));
  const scores = await db.select().from(t.topicScores).where(eq(t.topicScores.ruleVersionId, version.id));
  const confident = flags.filter(
    (f) => scores.find((s) => s.studentId === f.studentId && s.topicId === f.topicId)?.confidence !== "low",
  );
  const byTag = new Map<string, typeof confident>();
  for (const f of confident) {
    const key = `${f.topicId}|${f.evidence.code}`;
    byTag.set(key, [...(byTag.get(key) ?? []), f]);
  }
  const feedback = new Map((await cohortFeedback(scope)).map((f) => [f.matchKey, f.verdict]));
  const shared = [...byTag.values()].filter((list) => list.length >= 2);
  const examples = await trails(scope, [
    ...new Set(shared.map((list) => list[0].evidence.answerIds[0].split(":")[0])),
  ]);
  return shared
    .map((list) => {
      const [first] = list;
      const example = examples.find((a) => a.answerId === first.evidence.answerIds[0]);
      const members = list
        .map((f) => ({ studentId: f.studentId, name: scope.members.get(f.studentId)!.displayName }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        topicId: first.topicId,
        topicName: topicName(scope, first.topicId),
        code: first.evidence.code!,
        label: first.evidence.label!,
        example: example
          ? `${example.questionText} dijawab ${example.chosen}, seharusnya ${example.correct}.`
          : "",
        wrongAnswers: list.reduce((n, f) => n + f.evidence.answerIds.length, 0),
        members,
        activity: `Bahas bersama pola "${first.evidence.label!.toLowerCase()}" dengan dua contoh soal, lalu tiap anggota menjelaskan satu soal.`,
        howToCheck: "Beri dua soal sejenis dan periksa apakah pola yang sama muncul lagi.",
        done: list.every((f) => feedback.get(f.matchKey) === "done"),
      };
    })
    .sort((a, b) => b.members.length - a.members.length || a.code.localeCompare(b.code));
}
