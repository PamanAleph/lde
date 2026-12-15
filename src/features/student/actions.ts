"use server";

import { randomInt } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/shared/auth";
import { opaqueId } from "@/shared/auth/cookie";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { ActionResult } from "@/shared/domain";
import { forbidden, invalid, notFound, ok, fail } from "@/shared/domain/result";
import { closeStaleSessions, newId } from "@/shared/pipeline";
import { respondToFlagSchema, startSessionSchema } from "./schema";
import { sessionView } from "./server/data";
import type { ResponseReason, SessionResume, SessionView } from "./types";

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function startSession(examId: string): Promise<ActionResult<SessionView>> {
  const user = await getSession();
  if (user?.role !== "student") return forbidden();
  const input = startSessionSchema.safeParse({ examId });
  if (!input.success) return invalid(input.error);
  await closeStaleSessions();

  const db = await getDb();
  const [exam] = await db
    .select()
    .from(t.exams)
    .where(and(eq(t.exams.id, input.data.examId), eq(t.exams.status, "aktif")));
  if (!exam) return notFound();
  const members = (await db.select().from(t.examQuestions).where(eq(t.examQuestions.examId, exam.id))).sort(
    (a, b) => a.position - b.position,
  );
  const ids = members.map((m) => m.questionId);
  const questions = ids.length ? await db.select().from(t.questions).where(inArray(t.questions.id, ids)) : [];
  const options = ids.length ? await db.select().from(t.options).where(inArray(t.options.questionId, ids)) : [];

  const snapshot = ids.flatMap((questionId) => {
    const latest = questions.filter((q) => q.id === questionId).sort((a, b) => b.version - a.version)[0];
    if (!latest || latest.status === "draf" || latest.status === "pensiun") return [];
    const own = options.filter((o) => o.questionId === questionId && o.version === latest.version);
    return [{ questionId, version: latest.version, optionOrder: shuffle(own.map((o) => o.id)) }];
  });
  if (!snapshot.length) return fail("conflict", "Paket ujian ini belum punya soal yang bisa dipakai");

  const [session] = await db
    .insert(t.sessions)
    .values({
      id: newId("ses"),
      studentId: user.userId,
      examId: exam.id,
      mode: "latihan",
      source: "live",
      timeLimitSec: exam.timeLimitSec,
      snapshot,
      startedAt: new Date().toISOString(),
    })
    .returning();
  return ok(await sessionView(db, session));
}

export async function respondToFlag(
  flagId: string,
  text: string,
  reason?: ResponseReason,
): Promise<ActionResult<{ id: string }>> {
  const user = await getSession();
  if (user?.role !== "student") return forbidden();
  const input = respondToFlagSchema.safeParse({ flagId, text, reason });
  if (!input.success) return invalid(input.error);
  if (!input.data.text && !input.data.reason) return fail("invalid", "Tulis tanggapan atau pilih alasan");

  const db = await getDb();
  const own = await db.select().from(t.flags).where(eq(t.flags.studentId, user.userId));
  const ids = await Promise.all(own.map((f) => opaqueId(f.id)));
  const flag = own[ids.indexOf(input.data.flagId)];
  if (!flag) return notFound();
  const id = newId("rsp");
  await db.insert(t.studentResponses).values({
    id,
    flagId: flag.id,
    matchKey: flag.matchKey,
    studentId: user.userId,
    reason: input.data.reason ?? "lainnya",
    text: input.data.text,
    createdAt: new Date().toISOString(),
  });
  revalidatePath("/student/me/data");
  return ok({ id });
}

/**
 * State to continue a session after a reload. Closes the session first when its deadline has
 * passed or it went silent, then answers `{ ended: true }`. Own sessions only.
 */
export async function getSessionResume(sessionId: string): Promise<ActionResult<SessionResume>> {
  const user = await getSession();
  if (user?.role !== "student") return forbidden();
  const input = z.string().min(1).safeParse(sessionId);
  if (!input.success) return invalid(input.error);
  await closeStaleSessions();

  const db = await getDb();
  const [session] = await db
    .select()
    .from(t.sessions)
    .where(and(eq(t.sessions.id, input.data), eq(t.sessions.studentId, user.userId)));
  if (!session) return notFound();
  if (session.endedAt) return ok({ ended: true, reason: session.endReason ?? "ditinggalkan" });

  const view = await sessionView(db, session);
  const events = (
    await db
      .select({ type: t.events.type, seq: t.events.seq, mono: t.events.monoMs, payload: t.events.payload })
      .from(t.events)
      .where(eq(t.events.sessionId, session.id))
  ).sort((a, b) => a.seq - b.seq);
  const shown = events.filter((e) => e.type === "question_shown" || e.type === "question_revisited").at(-1);
  const answered = new Set(view.answeredIds);
  let index = shown ? view.questions.findIndex((q) => q.questionId === shown.payload.questionId) : -1;
  if (index < 0 || answered.has(view.questions[index].questionId)) {
    const next = view.questions.findIndex((q, i) => i > index && !answered.has(q.questionId));
    index = next >= 0 ? next : Math.max(0, index);
  }
  const now = new Date();
  const left = Date.parse(session.startedAt) + session.timeLimitSec * 1000 - now.getTime();
  return ok({
    ended: false,
    sessionId: session.id,
    questions: view.questions,
    answeredIds: view.answeredIds,
    currentIndex: index,
    lastSeq: Math.max(0, ...events.filter((e) => e.type !== "session_end").map((e) => e.seq)),
    lastMonoMs: Math.max(0, ...events.map((e) => e.mono)),
    secondsLeft: Math.max(0, Math.ceil(left / 1000)),
    serverNow: now.toISOString(),
  });
}
