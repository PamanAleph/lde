import "server-only";
import { and, eq } from "drizzle-orm";
import { requireRole } from "@/shared/auth";
import { opaqueId } from "@/shared/auth/cookie";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { weekOf } from "@/shared/domain/dates";
import type { FlagKind } from "@/shared/domain";
import type { EventType } from "@/shared/events";
import { activeRuleVersion, closeStaleSessions } from "@/shared/pipeline";
import type { MyData, SessionResult, SessionView, StudentHome } from "../types";
import { answersOf, sessionView, topError, topicMap } from "./data";

async function context() {
  const { userId } = await requireRole("student");
  await closeStaleSessions();
  const db = await getDb();
  const [user] = await db.select().from(t.users).where(eq(t.users.id, userId));
  return { db, user };
}

export async function getStudentHome(): Promise<StudentHome> {
  const { db, user } = await context();
  const version = await activeRuleVersion(db);
  const sessions = await db.select().from(t.sessions).where(eq(t.sessions.studentId, user.id));
  const ended = sessions.filter((s) => s.endedAt).sort((a, b) => b.endedAt!.localeCompare(a.endedAt!));
  const examRows = await db.select().from(t.exams).where(eq(t.exams.status, "aktif"));
  const examQuestions = await db.select().from(t.examQuestions);
  const exams = examRows
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((e) => ({
      examId: e.id,
      title: e.title,
      topicId: e.topicId,
      questionCount: examQuestions.filter((q) => q.examId === e.id).length,
      timeLimitSec: e.timeLimitSec,
      timesDone: ended.filter((s) => s.examId === e.id).length,
    }));

  const topics = (await db.select().from(t.topics))
    .filter((x) => x.level === "topik")
    .sort((a, b) => a.position - b.position);
  const scores = await db
    .select()
    .from(t.topicScores)
    .where(and(eq(t.topicScores.studentId, user.id), eq(t.topicScores.ruleVersionId, version.id)));
  const own = topics.flatMap((topic) => {
    const score = scores.find((s) => s.topicId === topic.id);
    return score ? [{ topic, score }] : [];
  });

  const points = own.map(({ topic, score }) => {
    const byWeek = new Map<string, number>();
    for (const p of score.history) if (p.confidence !== "low") byWeek.set(weekOf(p.at), p.spt);
    return { topicId: topic.id, name: topic.name, byWeek };
  });
  const weeks = [...new Set(points.flatMap((p) => [...p.byWeek.keys()]))].sort().slice(-4);
  const trend = points.map((p) => ({
    topicId: p.topicId,
    name: p.name,
    points: weeks.flatMap((week) => (p.byWeek.has(week) ? [{ week, spt: Math.round(p.byWeek.get(week)!) }] : [])),
  }));

  const weakest = own
    .filter(({ score }) => score.confidence !== "low" && score.segment !== "mastered")
    .sort((a, b) => a.score.spt! - b.score.spt!)[0];
  const weakExam = weakest && exams.find((e) => e.topicId === weakest.topic.id);
  const least = [...exams].sort((a, b) => a.timesDone - b.timesDone)[0];
  const next = weakExam
    ? { examId: weakExam.examId, title: weakExam.title, reason: `${weakest.topic.name} paling perlu dilatih saat ini.` }
    : least
      ? { examId: least.examId, title: least.title, reason: "Latihanmu di topik ini masih paling sedikit." }
      : null;

  return {
    name: user.displayName,
    isGuest: user.kind === "guest",
    next,
    lastSessionId: ended[0]?.id ?? null,
    exams: exams.map(({ topicId: _, ...e }) => e),
    topicMap: await topicMap(db, user.id),
    trend,
    topError: await topError(db, await answersOf(db, user.id)),
  };
}

/** null when the session does not exist or belongs to someone else. */
async function ownSession(sessionId: string) {
  const { db, user } = await context();
  const [session] = await db
    .select()
    .from(t.sessions)
    .where(and(eq(t.sessions.id, sessionId), eq(t.sessions.studentId, user.id)));
  return { db, user, session };
}

export async function getSessionView(sessionId: string): Promise<SessionView | null> {
  const { db, session } = await ownSession(sessionId);
  return session ? sessionView(db, session) : null;
}

export async function getSessionResult(sessionId: string): Promise<SessionResult | "not_ended" | null> {
  const { db, user, session } = await ownSession(sessionId);
  if (!session) return null;
  if (!session.endedAt) return "not_ended";

  const events = await db.select().from(t.events).where(eq(t.events.sessionId, session.id));
  const submitted = new Map(
    events
      .filter((e) => e.type === "answer_submitted")
      // Newest first, so the first submit is the one the map keeps.
      .sort((a, b) => b.seq - a.seq)
      .map((e) => [e.payload.questionId as string, e.payload.isCorrect as boolean]),
  );
  const all = await answersOf(db, user.id);
  const mine = all.filter((a) => a.sessionId === session.id);
  const [exam] = await db.select().from(t.exams).where(eq(t.exams.id, session.examId));
  const map = await topicMap(db, user.id);
  const topic = map.find((m) => m.topicId === exam.topicId);

  const answers = session.snapshot.map((item, index) => ({
    position: index + 1,
    isCorrect: submitted.get(item.questionId) ?? null,
    activeSec: mine.find((a) => a.questionId === item.questionId)?.activeSec ?? null,
  }));
  const total = answers.length;
  const correct = answers.filter((a) => a.isCorrect).length;
  const skipped = answers.filter((a) => a.isCorrect === null).length;
  const error = await topError(db, mine);

  const bySubtopic = (topic?.subtopics ?? [])
    .map((s) => {
      const own = mine.filter((a) => a.subtopicId === s.id);
      return { name: s.name, n: own.length, share: own.filter((a) => a.isCorrect).length / (own.length || 1) };
    })
    .filter((s) => s.n > 0)
    .sort((a, b) => b.share - a.share);
  const best = bySubtopic[0];
  const worst = bySubtopic[bySubtopic.length - 1];

  const good =
    best && best.share >= 0.75
      ? `Bagian ${best.name.toLowerCase()} sudah kamu kerjakan dengan baik.`
      : correct > 0
        ? `Kamu menjawab benar ${correct} dari ${total} soal.`
        : "Kamu sudah mencoba sampai sesi ini selesai dicatat.";
  const improve = error
    ? `Perhatikan pola ini: ${error.label.toLowerCase()}.`
    : skipped > 0
      ? `Masih ada ${skipped} soal yang belum kamu jawab.`
      : correct < total
        ? "Periksa lagi langkah hitungmu sebelum mengirim jawaban."
        : "Pertahankan ketelitianmu saat waktu terbatas.";
  const nextStep =
    worst && worst.share < 1
      ? `Langkah berikutnya: latih lagi ${worst.name.toLowerCase()}.`
      : "Langkah berikutnya: coba latihan pada topik lain.";

  return {
    sessionId: session.id,
    title: exam.title,
    endedAt: session.endedAt,
    endReason: session.endReason ?? "ditinggalkan",
    durationSec: Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 1000),
    correct,
    total,
    answers,
    feedback: [good, improve, nextStep],
    topError: error,
    topicMap: map,
    retryExamId: session.examId,
  };
}

const LABEL: Record<FlagKind, string> = {
  D1: "Kamu sering menjawab terlalu cepat",
  D1_VERIFY: "Beberapa jawabanmu sangat cepat dan benar; mentor mungkin mengajakmu membahasnya",
  D2: "Kamu sering mengganti jawaban",
  D3: "Kamu sudah paham; sekarang latih kecepatan",
  D4: "Ada pola kesalahan yang berulang",
};
const BASIS: Record<FlagKind, string> = {
  D1: "Dilihat dari waktu dan hasil jawabanmu di sesi latihan.",
  D1_VERIFY: "Dilihat dari waktu dan hasil jawabanmu pada soal yang sulit.",
  D2: "Dilihat dari pergantian pilihan sebelum jawaban dikirim.",
  D3: "Dilihat dari ketepatan dan waktu pengerjaanmu.",
  D4: "Dilihat dari pilihan salah yang kamu ambil.",
};

export async function getMyData(): Promise<MyData> {
  const { db, user } = await context();
  const version = await activeRuleVersion(db);
  const events = await db
    .select({ type: t.events.type, sessionId: t.events.sessionId })
    .from(t.events)
    .where(eq(t.events.studentId, user.id));
  const sessions = await db.select().from(t.sessions).where(eq(t.sessions.studentId, user.id));
  const exams = await db.select().from(t.exams);
  const topics = await db.select().from(t.topics);
  const flags = await db
    .select()
    .from(t.flags)
    .where(and(eq(t.flags.studentId, user.id), eq(t.flags.ruleVersionId, version.id)));
  // The stored id spells out the detection code, which students never see.
  const labelled = await Promise.all(flags.map(async (f) => ({ ...f, publicId: await opaqueId(f.id) })));
  const responses = (await db.select().from(t.studentResponses).where(eq(t.studentResponses.studentId, user.id))).sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );

  const counts = new Map<string, number>();
  for (const e of events) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);

  return {
    pseudonym: user.pseudonym,
    eventCounts: [...counts].sort().map(([type, count]) => ({ type: type as EventType, count })),
    sessions: sessions
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((s) => ({
        sessionId: s.id,
        endedAt: s.endedAt,
        examTitle: exams.find((e) => e.id === s.examId)!.title,
        durationSec: s.endedAt ? Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000) : null,
        endReason: s.endReason,
        events: events.filter((e) => e.sessionId === s.id).length,
      })),
    visibility: [
      { who: "Kamu", what: "Semua data latihanmu di halaman ini." },
      { who: "Mentor", what: "Jawaban, waktu pengerjaan, dan saran untuk membantumu." },
      { who: "Penyusun soal", what: "Statistik soal tanpa namamu." },
      { who: "Manajemen", what: "Ringkasan kelas tanpa namamu." },
      { who: "Keluarga", what: "Hanya ringkasan mingguan yang sudah disetujui mentor." },
    ],
    labels: labelled
      .sort((a, b) => a.topicId.localeCompare(b.topicId) || a.publicId.localeCompare(b.publicId))
      .map((f) => {
        const response = responses.find((r) => r.matchKey === f.matchKey);
        return {
          flagId: f.publicId,
          topicName: topics.find((x) => x.id === f.topicId)!.name,
          text: f.kind === "D4" && f.evidence.label ? `${LABEL.D4}: ${f.evidence.label.toLowerCase()}` : LABEL[f.kind],
          basis: BASIS[f.kind],
          response: response ? { text: response.text, createdAt: response.createdAt } : null,
        };
      }),
  };
}
