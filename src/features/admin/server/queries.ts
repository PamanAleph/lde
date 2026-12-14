/** Aggregates only: nothing here returns a student or mentor name or id. */
import "server-only";
import { eq, isNull } from "drizzle-orm";
import { requireRole } from "@/shared/auth";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { QuestionStatus, Segment, SignalKind, Verdict } from "@/shared/domain";
import { activeRuleVersion } from "@/shared/pipeline";
import type { AdminOverview, RuleVersionRow } from "../types";

const KINDS: SignalKind[] = ["D1", "D1_VERIFY", "D2", "D3", "D4", "WEAK"];
const SEGMENTS: Segment[] = ["mastered", "slow", "growing", "weak", "insufficient"];
const STATUSES: QuestionStatus[] = ["draf", "ditinjau", "kalibrasi", "aktif", "ditandai", "pensiun"];

async function context() {
  await requireRole("admin");
  return getDb();
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const db = await context();
  const version = await activeRuleVersion(db);
  const students = (await db.select().from(t.users).where(eq(t.users.role, "student"))).filter(
    (u) => u.kind !== "fixture",
  );
  const real = new Set(students.map((u) => u.id));
  const guests = new Set(students.filter((u) => u.kind === "guest").map((u) => u.id));
  const sessions = (await db.select().from(t.sessions)).filter((s) => real.has(s.studentId));
  const ended = sessions.filter((s) => s.endedAt);

  const scores = await db.select().from(t.topicScores).where(eq(t.topicScores.ruleVersionId, version.id));
  const subtopics = (await db.select().from(t.topics))
    .filter((x) => x.level === "subtopik")
    .sort((a, b) => a.id.localeCompare(b.id));
  const segments = subtopics.map((topic) => {
    const counts = Object.fromEntries(SEGMENTS.map((s) => [s, 0])) as Record<Segment, number>;
    for (const student of students) {
      counts[scores.find((x) => x.studentId === student.id && x.topicId === topic.id)?.segment ?? "insufficient"]++;
    }
    return { subtopicId: topic.id, name: topic.name, counts };
  });

  const feedback = (await db.select().from(t.signalFeedback).where(isNull(t.signalFeedback.revokedAt))).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const latest = [...new Map(feedback.map((f) => [f.matchKey, f])).values()];
  const count = (kind: SignalKind, verdict: Verdict) =>
    latest.filter((f) => f.matchKey.split(":")[2] === kind && f.verdict === verdict).length;
  const byKind = KINDS.map((kind) => ({
    kind,
    agree: count(kind, "agree"),
    disagree: count(kind, "disagree"),
    wrongLabel: count(kind, "wrong_label"),
  }));

  const questions = (await db.select().from(t.questions)).filter((q) => !q.isFixture);
  const newest = new Map<string, (typeof questions)[number]>();
  for (const q of questions) if ((newest.get(q.id)?.version ?? 0) < q.version) newest.set(q.id, q);
  const statusCounts = Object.fromEntries(
    STATUSES.map((s) => [s, [...newest.values()].filter((q) => q.status === s).length]),
  ) as Record<QuestionStatus, number>;
  const stats = await db.select().from(t.itemStats).where(eq(t.itemStats.ruleVersionId, version.id));

  const signals = await db.select().from(t.signals).where(eq(t.signals.ruleVersionId, version.id));
  const summaries = await db.select().from(t.familySummaries);
  const computed = scores.map((s) => s.computedAt).sort();
  // Four weeks back from the latest activity, so the seed stays visible on any date.
  const since = Math.max(0, ...ended.map((s) => Date.parse(s.endedAt!))) - 28 * 86_400_000;
  const recent = sessions.filter((s) => Date.parse(s.startedAt) >= since);
  const durations = recent
    .filter((s) => s.endedAt)
    .map((s) => (Date.parse(s.endedAt!) - Date.parse(s.startedAt)) / 1000)
    .sort((a, b) => a - b);

  return {
    students: students.length,
    sessions: ended.length,
    guestSessions: ended.filter((s) => guests.has(s.studentId)).length,
    ruleLabel: version.label,
    computedAt: computed.at(-1) ?? version.createdAt,
    segments,
    agreement: {
      overall: {
        agree: byKind.reduce((n, k) => n + k.agree, 0),
        total: byKind.reduce((n, k) => n + k.agree + k.disagree + k.wrongLabel, 0),
      },
      byKind,
    },
    bank: { statusCounts, calibrating: statusCounts.kalibrasi },
    d5: stats
      .flatMap((s) => {
        const findings = s.d5Findings.filter((f) => f.met).map((f) => ({ code: f.code, message: f.message }));
        const current = newest.get(s.questionId)?.version === s.questionVersion;
        return findings.length && current ? [{ questionId: s.questionId, findings }] : [];
      })
      .sort((a, b) => a.questionId.localeCompare(b.questionId)),
    usage: {
      sessionsEnded: recent.filter((s) => s.endedAt).length,
      sessionsStarted: recent.length,
      medianDurationSec: Math.round(durations[Math.floor(durations.length / 2)] ?? 0),
      signals: signals.length,
      familyApproved: summaries.filter((f) => f.approvedAt).length,
    },
  };
}

export async function getRuleVersions(): Promise<RuleVersionRow[]> {
  const db = await context();
  const active = await activeRuleVersion(db);
  const versions = await db.select().from(t.ruleVersions);
  const signals = await db.select({ v: t.signals.ruleVersionId, kind: t.signals.kind }).from(t.signals);
  const computed = new Set(
    (await db.selectDistinct({ v: t.topicScores.ruleVersionId }).from(t.topicScores)).map((r) => r.v),
  );
  return versions
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((v) => ({
      id: v.id,
      label: v.label,
      note: v.note,
      createdAt: v.createdAt,
      active: v.id === active.id,
      config: v.config,
      signalCounts: computed.has(v.id)
        ? (Object.fromEntries(
            KINDS.map((k) => [k, signals.filter((s) => s.v === v.id && s.kind === k).length]),
          ) as Record<SignalKind, number>)
        : null,
    }));
}
