"use server";

import { randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getSession } from "@/shared/auth";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { ActionResult, QuestionStatus } from "@/shared/domain";
import { fail, forbidden, invalid, notFound, ok } from "@/shared/domain/result";
import { newId } from "@/shared/pipeline";
import { wordCount } from "@/shared/seed";
import { saveExamSchema, saveQuestionSchema, setQuestionStatusSchema } from "./schema";
import type { SaveQuestionInput } from "./types";

const isAuthor = async () => (await getSession())?.role === "author";

/** Every save is a new version, so old answers stay bound to what the student saw. */
export async function saveQuestion(input: SaveQuestionInput): Promise<ActionResult<{ id: string; version: number }>> {
  if (!(await isAuthor())) return forbidden();
  const parsed = saveQuestionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const q = parsed.data;
  const db = await getDb();

  const result = await db.transaction(async (tx): Promise<ActionResult<{ id: string; version: number }>> => {
    const [subtopic] = await tx.select().from(t.topics).where(eq(t.topics.id, q.subtopicId));
    if (subtopic?.level !== "subtopik") return fail("invalid", "Subtopik tidak ditemukan");
    const tagIds = q.options.flatMap((o) => (!o.isCorrect && o.misconceptionId ? [o.misconceptionId] : []));
    const tags = await tx.select().from(t.misconceptions).where(inArray(t.misconceptions.id, tagIds));
    if (tagIds.some((id) => tags.find((m) => m.id === id)?.topicId !== subtopic.parentId)) {
      return fail("invalid", "Tag miskonsepsi harus dari topik yang sama");
    }
    const versions = q.id ? await tx.select().from(t.questions).where(eq(t.questions.id, q.id)).for("update") : [];
    const previous = versions.sort((a, b) => b.version - a.version)[0];
    if (q.id && (!previous || previous.isFixture)) return notFound();

    const id = previous?.id ?? newId("q");
    const version = (previous?.version ?? 0) + 1;
    // A revised live question has no answers yet, so it goes back to calibration.
    const status: QuestionStatus = !previous
      ? "draf"
      : previous.status === "aktif" || previous.status === "ditandai"
        ? "kalibrasi"
        : previous.status;
    await tx.insert(t.questions).values({
      id,
      version,
      topicId: q.subtopicId,
      text: q.text,
      hint: q.hint,
      explanation: q.explanation,
      difficultyAuthor: q.difficulty,
      expectedSec: q.expectedSec,
      wordCount: wordCount(
        q.text,
        q.options.map((o) => o.text),
      ),
      status,
      isFixture: false,
      createdAt: new Date().toISOString(),
    });
    await tx.insert(t.options).values(
      q.options.map((o, position) => ({
        id: `opt_${randomBytes(9).toString("base64url")}`,
        questionId: id,
        version,
        text: o.text,
        isCorrect: o.isCorrect,
        misconceptionId: o.isCorrect ? null : o.misconceptionId,
        position,
      })),
    );
    return ok({ id, version });
  });
  if (result.ok) revalidatePath("/author", "layout");
  return result;
}

export async function setQuestionStatus(id: string, status: QuestionStatus): Promise<ActionResult<null>> {
  if (!(await isAuthor())) return forbidden();
  const input = setQuestionStatusSchema.safeParse({ id, status });
  if (!input.success) return invalid(input.error);
  const db = await getDb();
  const versions = await db.select().from(t.questions).where(eq(t.questions.id, input.data.id));
  const latest = versions.sort((a, b) => b.version - a.version)[0];
  if (!latest || latest.isFixture) return notFound();
  await db
    .update(t.questions)
    .set({ status: input.data.status })
    .where(and(eq(t.questions.id, latest.id), eq(t.questions.version, latest.version)));
  revalidatePath("/author", "layout");
  return ok(null);
}

/** Question order = array order; only aktif or kalibrasi, same topic. Running sessions keep their snapshot. */
export async function saveExam(input: {
  examId: string;
  timeLimitSec: number;
  questionIds: string[];
}): Promise<ActionResult<null>> {
  if (!(await isAuthor())) return forbidden();
  const parsed = saveExamSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { examId, timeLimitSec, questionIds } = parsed.data;
  const db = await getDb();

  const result = await db.transaction(async (tx): Promise<ActionResult<null>> => {
    const [exam] = await tx.select().from(t.exams).where(eq(t.exams.id, examId)).for("update");
    if (!exam || exam.status !== "aktif") return notFound();
    const questions = await tx.select().from(t.questions).where(inArray(t.questions.id, questionIds));
    const topics = await tx.select().from(t.topics);
    for (const id of questionIds) {
      const latest = questions.filter((q) => q.id === id).sort((a, b) => b.version - a.version)[0];
      if (!latest || latest.isFixture) return fail("invalid", "Soal tidak ditemukan");
      if (latest.status !== "aktif" && latest.status !== "kalibrasi") {
        return fail("invalid", "Hanya soal berstatus aktif atau kalibrasi yang bisa dipakai");
      }
      if (topics.find((x) => x.id === latest.topicId)?.parentId !== exam.topicId) {
        return fail("invalid", "Semua soal harus dari topik paket ujian");
      }
    }
    await tx.update(t.exams).set({ timeLimitSec }).where(eq(t.exams.id, examId));
    await tx.delete(t.examQuestions).where(eq(t.examQuestions.examId, examId));
    await tx
      .insert(t.examQuestions)
      .values(questionIds.map((questionId, i) => ({ examId, questionId, position: i + 1 })));
    return ok(null);
  });
  if (result.ok) revalidatePath("/author", "layout");
  return result;
}
