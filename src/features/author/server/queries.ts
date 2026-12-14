import "server-only";
import { and, eq } from "drizzle-orm";
import { requireRole } from "@/shared/auth";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { QuestionStatus } from "@/shared/domain";
import type { ExamBuilder, ExamQ, FormOptions, QuestionBank, QuestionDetail } from "../types";
import { loadBank, toRow, type Bank } from "./data";

async function context() {
  await requireRole("author");
  return getDb();
}

const STATUSES: QuestionStatus[] = ["draf", "ditinjau", "kalibrasi", "aktif", "ditandai", "pensiun"];

export async function getQuestionBank(f?: { status?: QuestionStatus; topicId?: string }): Promise<QuestionBank> {
  const bank = await loadBank(await context());
  const topicOf = (subtopicId: string) => bank.topics.find((x) => x.id === subtopicId)!.parentId;
  const inTopic = bank.questions.filter((q) => !f?.topicId || topicOf(q.topicId) === f.topicId);
  return {
    total: inTopic.length,
    statusCounts: Object.fromEntries(
      STATUSES.map((s) => [s, inTopic.filter((q) => q.status === s).length]),
    ) as QuestionBank["statusCounts"],
    topics: bank.topics.filter((x) => x.level === "topik").map((x) => ({ id: x.id, name: x.name })),
    rows: inTopic.filter((q) => !f?.status || q.status === f.status).map((q) => toRow(bank, q)),
  };
}

export async function getQuestion(id: string): Promise<QuestionDetail | null> {
  const db = await context();
  const bank = await loadBank(db);
  const q = bank.questions.find((x) => x.id === id);
  if (!q) return null;
  const options = (
    await db
      .select()
      .from(t.options)
      .where(and(eq(t.options.questionId, q.id), eq(t.options.version, q.version)))
  ).sort((a, b) => Number(b.isCorrect) - Number(a.isCorrect) || a.position - b.position);
  const tags = await db.select().from(t.misconceptions);
  const row = toRow(bank, q);
  const stat = bank.stats.get(`${q.id}@${q.version}`);
  const rules = bank.version.config;
  const distractors = options
    .filter((o) => !o.isCorrect)
    .map((o) => ({
      text: o.text,
      code: tags.find((m) => m.id === o.misconceptionId)?.code ?? "",
      share: stat?.distractorShare[o.id] ?? 0,
    }));
  return {
    row,
    input: {
      id: q.id,
      text: q.text,
      hint: q.hint,
      explanation: q.explanation,
      subtopicId: q.topicId,
      difficulty: q.difficultyAuthor,
      expectedSec: q.expectedSec,
      options: options.map((o) => ({ text: o.text, isCorrect: o.isCorrect, misconceptionId: o.misconceptionId })),
    },
    wordCount: q.wordCount,
    readingSec: q.wordCount / rules.readingWps,
    stats:
      stat && stat.n >= rules.d5.minAnswers
        ? {
            pCorrect: stat.pCorrect,
            discrimination: stat.discrimination,
            medianSec: stat.medianSec,
            expectedRatio: stat.medianSec / q.expectedSec,
            wrongCount: Math.round(stat.n * (1 - stat.pCorrect)),
            distractors,
            trapShare: Math.max(0, ...distractors.map((d) => d.share)),
            checks: stat.d5Findings.map((c) => ({ code: c.code, pass: !c.met, value: c.value })),
          }
        : null,
  };
}

export async function getQuestionFormOptions(): Promise<FormOptions> {
  const db = await context();
  const topics = (await db.select().from(t.topics)).sort((a, b) => a.position - b.position);
  const tags = await db.select().from(t.misconceptions);
  return {
    subtopics: topics
      .filter((x) => x.level === "subtopik")
      .map((x) => ({
        id: x.id,
        name: x.name,
        topicId: x.parentId!,
        topicName: topics.find((p) => p.id === x.parentId)!.name,
      })),
    misconceptions: tags
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((m) => ({ id: m.id, topicId: m.topicId, code: m.code, label: m.label })),
  };
}

export async function getExamBuilder(examId?: string): Promise<ExamBuilder> {
  const db = await context();
  const bank = await loadBank(db);
  const exams = (await db.select().from(t.exams))
    .filter((e) => e.status === "aktif")
    .sort((a, b) => Number(b.isDemo) - Number(a.isDemo) || a.id.localeCompare(b.id));
  const exam = exams.find((e) => e.id === examId) ?? exams[0];
  const members = (await db.select().from(t.examQuestions).where(eq(t.examQuestions.examId, exam.id))).sort(
    (a, b) => a.position - b.position,
  );
  const toExamQ = (q: Bank["questions"][number]): ExamQ => {
    const row = toRow(bank, q);
    return {
      questionId: q.id,
      text: q.text,
      subtopicName: row.subtopicName,
      difficulty: q.difficultyAuthor,
      flagged: q.status === "ditandai" || row.findings.length > 0,
    };
  };
  const chosen = new Set(members.map((m) => m.questionId));
  const topicOf = (subtopicId: string) => bank.topics.find((x) => x.id === subtopicId)!.parentId;
  return {
    exams: exams.map((e) => ({ id: e.id, title: e.title })),
    examId: exam.id,
    timeLimitSec: exam.timeLimitSec,
    questions: members.flatMap((m) => {
      const q = bank.questions.find((x) => x.id === m.questionId);
      return q ? [toExamQ(q)] : [];
    }),
    available: bank.questions
      .filter(
        (q) =>
          !chosen.has(q.id) &&
          (q.status === "aktif" || q.status === "kalibrasi") &&
          topicOf(q.topicId) === exam.topicId,
      )
      .map(toExamQ),
  };
}
