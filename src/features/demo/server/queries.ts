import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { wibDay } from "@/shared/domain/dates";
import { activeRuleVersion } from "@/shared/pipeline";
import type { DemoState, TryInfo } from "../types";

export async function getDemoState(): Promise<DemoState> {
  const db = await getDb();
  const students = (await db.select().from(t.users).where(eq(t.users.role, "student"))).filter(
    (u) => u.kind !== "fixture",
  );
  const guests = new Set(students.filter((u) => u.kind === "guest").map((u) => u.id));
  const today = wibDay(new Date());
  const sessions = await db.select().from(t.sessions).where(eq(t.sessions.source, "live"));
  return {
    demoMode: process.env.DEMO_MODE === "true",
    seed: 42,
    students: students.length,
    guestSessionsToday: sessions.filter((s) => guests.has(s.studentId) && wibDay(s.startedAt) === today).length,
    ruleLabel: (await activeRuleVersion(db)).label,
  };
}

export async function getTryInfo(): Promise<TryInfo> {
  const db = await getDb();
  const [exam] = await db.select().from(t.exams).where(eq(t.exams.isDemo, true));
  const members = await db.select().from(t.examQuestions).where(eq(t.examQuestions.examId, exam.id));
  const questions = await db.select().from(t.questions);
  return {
    examId: exam.id,
    title: exam.title,
    questionCount: members.length,
    timeLimitSec: exam.timeLimitSec,
    subtopicCount: new Set(members.map((m) => questions.find((q) => q.id === m.questionId)!.topicId)).size,
  };
}
