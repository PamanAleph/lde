import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/shared/auth";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { SignalKind } from "@/shared/domain";
import { weekOf, wibDay } from "@/shared/domain/dates";
import { d2Stats, selectQueue } from "@/shared/engine";
import { closeStaleSessions } from "@/shared/pipeline";
import { FIXTURE_IDS } from "@/shared/seed";
import { queueFilterSchema } from "../schema";
import type {
  ClassMap,
  FamilyDraft,
  FamilyIndexRow,
  Group,
  MentorQueue,
  SignalDetail,
  StudentDetail,
} from "../types";
import { cohortFeedback, cohortSignals, groupsOf, scopeOf, toCards, topicName, trails } from "./data";
import { buildDraft } from "./family";

async function scope() {
  const { userId } = await requireRole("mentor");
  await closeStaleSessions();
  return scopeOf(await getDb(), userId);
}

export async function getMentorQueue(f?: { kind?: SignalKind; topicId?: string }): Promise<MentorQueue> {
  const s = await scope();
  const filter = queueFilterSchema.safeParse(f ?? {}).data ?? {};
  const rules = s.version.config;
  const now = new Date();
  const signals = (await cohortSignals(s)).filter((x) => s.members.get(x.studentId)!.kind !== "fixture");
  const decidedAt = new Map((await cohortFeedback(s)).map((x) => [x.matchKey, x.createdAt]));
  const decidedToday = signals.filter(
    (x) => x.status === "decided" && decidedAt.has(x.matchKey) && wibDay(decidedAt.get(x.matchKey)!) === wibDay(now),
  );
  // The cap comes before the filters, so filtering never reveals cards beyond today's ten.
  const queue = selectQueue(
    signals.filter((x) => x.status === "open"),
    decidedToday.length,
    rules,
  ).filter((x) => (!filter.kind || x.kind === filter.kind) && (!filter.topicId || x.topicId === filter.topicId));

  const topics = s.topics.filter((x) => x.level === "topik");
  const studentIds = new Set(s.students.map((u) => u.id));
  const scores = await s.db.select().from(t.topicScores).where(eq(t.topicScores.ruleVersionId, s.version.id));
  const insufficient = scores
    .filter((x) => studentIds.has(x.studentId) && x.confidence === "low" && topics.some((p) => p.id === x.topicId))
    .map((x) => ({
      studentId: x.studentId,
      name: s.members.get(x.studentId)!.displayName,
      topicName: topicName(s, x.topicId),
      answers: x.answers,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.topicName.localeCompare(b.topicName));

  const answers = await s.db.select().from(t.answerFeatures).where(eq(t.answerFeatures.ruleVersionId, s.version.id));
  const perStudentTopic = new Map<string, typeof answers>();
  for (const a of answers) {
    if (!studentIds.has(a.studentId)) continue;
    const key = `${a.studentId}:${a.topicId}`;
    perStudentTopic.set(key, [...(perStudentTopic.get(key) ?? []), a]);
  }
  const noSignalNotes = [...perStudentTopic.values()].flatMap((list) => {
    if (list.length < rules.minAnswersPerTopic) return [];
    const stats = d2Stats(list, { ruleVersionId: s.version.id, rules });
    if (stats.verdict !== "productive") return [];
    const { studentId, topicId } = list[0];
    return [
      {
        studentId,
        name: s.members.get(studentId)!.displayName,
        text: `Sering mengganti jawaban di ${topicName(s, topicId)}, dan pilihan akhirnya lebih sering benar. Tidak perlu tindakan.`,
      },
    ];
  });

  return {
    now: now.toISOString(),
    cards: await toCards(s, queue),
    decidedToday: await toCards(s, decidedToday),
    dailyCap: rules.limits.perMentorPerDay,
    insufficient,
    noSignalNotes,
    topics: topics.map((x) => ({ id: x.id, name: x.name })),
    compareIds: [...FIXTURE_IDS],
  };
}

export async function getSignalDetail(signalId: string): Promise<SignalDetail | null> {
  const s = await scope();
  const [signal] = await s.db.select().from(t.signals).where(eq(t.signals.id, signalId));
  if (!signal || !s.members.has(signal.studentId)) return null;
  const [version] = await s.db.select().from(t.ruleVersions).where(eq(t.ruleVersions.id, signal.ruleVersionId));
  const [score] = await s.db
    .select()
    .from(t.topicScores)
    .where(
      and(
        eq(t.topicScores.studentId, signal.studentId),
        eq(t.topicScores.topicId, signal.topicId),
        eq(t.topicScores.ruleVersionId, signal.ruleVersionId),
      ),
    );
  const ids = new Set(signal.evidenceAnswerIds);
  const evidence = await trails({ ...s, version }, [...new Set(signal.evidenceAnswerIds.map((a) => a.split(":")[0]))]);
  const [card] = await toCards(s, [signal]);
  return {
    card,
    segment: score?.segment ?? "insufficient",
    spt: signal.spt,
    ruleLabel: version.label,
    ruleVersionId: version.id,
    evidence: evidence.filter((a) => ids.has(a.answerId)),
    explain: signal.explain,
  };
}

export async function getStudentDetail(studentId: string): Promise<StudentDetail | null> {
  const s = await scope();
  const user = s.members.get(studentId);
  if (!user) return null;
  const sessions = (await s.db.select().from(t.sessions).where(eq(t.sessions.studentId, studentId)))
    .filter((x) => x.endedAt)
    .sort((a, b) => b.endedAt!.localeCompare(a.endedAt!));
  const exams = await s.db.select().from(t.exams);
  const answers = await trails(
    s,
    sessions.map((x) => x.id),
  );
  const scores = await s.db
    .select()
    .from(t.topicScores)
    .where(and(eq(t.topicScores.studentId, studentId), eq(t.topicScores.ruleVersionId, s.version.id)));
  const signals = (await cohortSignals(s))
    .filter((x) => x.studentId === studentId)
    .sort((a, b) => b.priority - a.priority);
  const history = (await cohortFeedback(s))
    .filter((x) => x.matchKey.startsWith(`${studentId}:`))
    .reverse()
    .map((x) => {
      const [, topicId, kind] = x.matchKey.split(":") as [string, string, SignalKind];
      return { kind, topicName: topicName(s, topicId), verdict: x.verdict, note: x.note, at: x.createdAt };
    });

  return {
    studentId,
    name: user.displayName,
    sessionCount: sessions.length,
    answerCount: answers.length,
    lastAt: sessions[0]?.endedAt ?? null,
    trend: s.topics
      .filter((x) => x.level === "topik")
      .flatMap((topic) => {
        const points = (scores.find((x) => x.topicId === topic.id)?.history ?? [])
          .filter((p) => p.confidence !== "low")
          .map((p) => ({ sessionId: p.sessionId, at: p.at, spt: p.spt }));
        return points.length ? [{ topicId: topic.id, name: topic.name, points }] : [];
      }),
    sessions: sessions.map((session) => ({
      sessionId: session.id,
      examTitle: exams.find((e) => e.id === session.examId)!.title,
      endedAt: session.endedAt!,
      answers: answers
        .filter((a) => a.sessionId === session.id)
        .map(({ sessionId: _, endedAt: __, ...a }) => a),
    })),
    signals: await toCards(s, signals),
    history,
  };
}

/** Class students, plus guests once they have answered something. */
export async function getClassMap(): Promise<ClassMap> {
  const s = await scope();
  const columns = s.topics
    .filter((x) => x.level === "topik")
    .flatMap((topic) =>
      s.topics
        .filter((x) => x.parentId === topic.id)
        .map((x) => ({ subtopicId: x.id, name: x.name, topicName: topic.name })),
    );
  const scores = await s.db.select().from(t.topicScores).where(eq(t.topicScores.ruleVersionId, s.version.id));
  const flags = await s.db.select().from(t.flags).where(eq(t.flags.ruleVersionId, s.version.id));
  return {
    columns,
    rows: s.students
      .filter((u) => u.kind === "seed" || scores.some((x) => x.studentId === u.id))
      .map((u) => ({
        studentId: u.id,
        name: u.displayName,
        cells: columns.map((c) => ({
          segment: scores.find((x) => x.studentId === u.id && x.topicId === c.subtopicId)?.segment ?? "insufficient",
          flags: flags.filter((f) => f.studentId === u.id && f.subtopicId === c.subtopicId).map((f) => f.kind),
        })),
      })),
  };
}

export async function getGroups(): Promise<Group[]> {
  return groupsOf(await scope());
}

export async function getFamilyIndex(): Promise<FamilyIndexRow[]> {
  const s = await scope();
  const ids = s.students.map((u) => u.id);
  const rows = ids.length
    ? await s.db.select().from(t.familySummaries).where(inArray(t.familySummaries.studentId, ids))
    : [];
  rows.sort((a, b) => (a.approvedAt ?? "").localeCompare(b.approvedAt ?? ""));
  const latest = new Map(rows.map((r) => [r.studentId, r]));
  return s.students.map((u) => {
    const row = latest.get(u.id);
    return {
      studentId: u.id,
      name: u.displayName,
      status: row?.readAt ? "read" : row?.approvedAt ? "approved" : "none",
    };
  });
}

export async function getFamilyDraft(studentId: string): Promise<FamilyDraft | null> {
  const s = await scope();
  const user = s.members.get(studentId);
  if (!user || user.kind === "fixture") return null;
  const [guardian] = await s.db.select().from(t.guardians).where(eq(t.guardians.studentId, studentId));
  const now = new Date().toISOString();
  const latest = (await s.db.select().from(t.familySummaries).where(eq(t.familySummaries.studentId, studentId)))
    .filter((r) => r.token && r.expiresAt! > now)
    .sort((a, b) => b.approvedAt!.localeCompare(a.approvedAt!))[0];
  const { draft, sources } = await buildDraft(s, studentId);
  return {
    studentId,
    studentName: user.displayName,
    guardianName: guardian?.displayName ?? `Wali ${user.displayName}`,
    weekOf: weekOf(now),
    draft,
    sources,
    approved: latest
      ? {
          text: latest.finalText!,
          url: familyUrl(latest.token!),
          expiresAt: latest.expiresAt!,
          readAt: latest.readAt,
        }
      : null,
  };
}

const familyUrl = (token: string) => `${process.env.APP_BASE_URL || "http://localhost:3000"}/family/${token}`;
