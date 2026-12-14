/** Reads shared by the student queries and actions. Every function is scoped to one student id. */
import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { AnswerFeature } from "@/shared/engine";
import { activeRuleVersion } from "@/shared/pipeline";
import type { SessionView, TopError, TopicMap } from "../types";

export async function topicMap(db: Db, studentId: string): Promise<TopicMap> {
  const version = await activeRuleVersion(db);
  const topics = (await db.select().from(t.topics)).sort((a, b) => a.position - b.position);
  const scores = await db
    .select()
    .from(t.topicScores)
    .where(and(eq(t.topicScores.studentId, studentId), eq(t.topicScores.ruleVersionId, version.id)));
  const segment = new Map(scores.map((s) => [s.topicId, s.segment]));
  return topics
    .filter((topic) => topic.level === "topik")
    .map((topic) => ({
      topicId: topic.id,
      name: topic.name,
      subtopics: topics
        .filter((s) => s.parentId === topic.id)
        .map((s) => ({ id: s.id, name: s.name, segment: segment.get(s.id) ?? "insufficient" })),
    }));
}

export async function answersOf(db: Db, studentId: string): Promise<AnswerFeature[]> {
  const version = await activeRuleVersion(db);
  return db
    .select()
    .from(t.answerFeatures)
    .where(and(eq(t.answerFeatures.studentId, studentId), eq(t.answerFeatures.ruleVersionId, version.id)));
}

/** Most repeated thinking error (at least twice) with up to two of the student's own examples. */
export async function topError(db: Db, answers: AnswerFeature[]): Promise<TopError> {
  const wrong = answers.filter((a) => a.wrongMisconceptionId);
  const counts = new Map<string, number>();
  for (const a of wrong) counts.set(a.wrongMisconceptionId!, (counts.get(a.wrongMisconceptionId!) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (!top || top[1] < 2) return null;
  const [tag] = await db.select().from(t.misconceptions).where(eq(t.misconceptions.id, top[0]));
  const examples = wrong
    .filter((a) => a.wrongMisconceptionId === top[0])
    .sort((a, b) => b.answeredAt.localeCompare(a.answeredAt))
    .slice(0, 2);
  const ids = examples.map((a) => a.questionId);
  const questions = await db.select().from(t.questions).where(inArray(t.questions.id, ids));
  const options = await db.select().from(t.options).where(inArray(t.options.questionId, ids));
  return {
    code: tag.code,
    label: tag.label,
    explanation: tag.explanation,
    count: top[1],
    examples: examples.map((a) => ({
      questionText: questions.find((q) => q.id === a.questionId && q.version === a.questionVersion)!.text,
      chosen: options.find((o) => o.id === a.optionId)!.text,
      correct: options.find(
        (o) => o.questionId === a.questionId && o.version === a.questionVersion && o.isCorrect,
      )!.text,
    })),
  };
}

/** The session as the student may see it: no keys, no correctness, no tags. */
export async function sessionView(db: Db, session: typeof t.sessions.$inferSelect): Promise<SessionView> {
  const ids = session.snapshot.map((q) => q.questionId);
  const [exam] = await db.select().from(t.exams).where(eq(t.exams.id, session.examId));
  const questions = await db.select().from(t.questions).where(inArray(t.questions.id, ids));
  const options = await db
    .select({ id: t.options.id, text: t.options.text })
    .from(t.options)
    .where(inArray(t.options.questionId, ids));
  const text = new Map(options.map((o) => [o.id, o.text]));
  const events = await db
    .select({ type: t.events.type, seq: t.events.seq, payload: t.events.payload })
    .from(t.events)
    .where(eq(t.events.sessionId, session.id));
  return {
    sessionId: session.id,
    studentId: session.studentId,
    examId: session.examId,
    title: exam.title,
    mode: "latihan",
    timeLimitSec: session.timeLimitSec,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    nextSeq: Math.max(0, ...events.map((e) => e.seq)) + 1,
    questions: session.snapshot.map((item, index) => {
      const q = questions.find((x) => x.id === item.questionId && x.version === item.version)!;
      return {
        questionId: q.id,
        version: q.version,
        position: index + 1,
        text: q.text,
        hint: q.hint,
        options: item.optionOrder.map((id) => ({ id, text: text.get(id)! })),
      };
    }),
    answeredIds: [
      ...new Set(events.filter((e) => e.type === "answer_submitted").map((e) => e.payload.questionId as string)),
    ],
  };
}
