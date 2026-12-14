"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getSession } from "@/shared/auth";
import { getDb, type Db } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { ActionResult, Verdict } from "@/shared/domain";
import { weekOf } from "@/shared/domain/dates";
import { forbidden, invalid, notFound, ok } from "@/shared/domain/result";
import { signalStatus } from "@/shared/engine";
import { newId } from "@/shared/pipeline";
import { approveFamilySummarySchema, markGroupDoneSchema, reviewSignalSchema, undoReviewSchema } from "./schema";
import { groupsOf, scopeOf, type Scope } from "./server/data";
import { buildDraft } from "./server/family";

async function mentorScope(db?: Db): Promise<Scope | null> {
  const user = await getSession();
  return user?.role === "mentor" ? scopeOf(db ?? (await getDb()), user.userId) : null;
}

async function cohortSignal(scope: Scope, signalId: string) {
  const [signal] = await scope.db.select().from(t.signals).where(eq(t.signals.id, signalId));
  return signal && scope.members.has(signal.studentId) ? signal : null;
}

/** Status is derived from the newest non-revoked feedback, on every rule version of the suggestion. */
async function refreshStatus(scope: Scope, matchKey: string) {
  const latest = (
    await scope.db
      .select()
      .from(t.signalFeedback)
      .where(and(eq(t.signalFeedback.matchKey, matchKey), isNull(t.signalFeedback.revokedAt)))
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  for (const signal of await scope.db.select().from(t.signals).where(eq(t.signals.matchKey, matchKey))) {
    await scope.db
      .update(t.signals)
      .set({ status: signalStatus(signal, latest ?? null, scope.version.config) })
      .where(eq(t.signals.id, signal.id));
  }
}

export async function reviewSignal(
  signalId: string,
  verdict: Verdict,
  note?: string,
): Promise<ActionResult<{ feedbackId: string }>> {
  const scope = await mentorScope();
  if (!scope) return forbidden();
  const input = reviewSignalSchema.safeParse({ signalId, verdict, note });
  if (!input.success) return invalid(input.error);
  const signal = await cohortSignal(scope, input.data.signalId);
  if (!signal) return notFound();
  const id = newId("fb");
  await scope.db.insert(t.signalFeedback).values({
    id,
    signalId: signal.id,
    matchKey: signal.matchKey,
    mentorId: scope.mentorId,
    verdict: input.data.verdict,
    note: input.data.note || null,
    sptSnapshot: signal.spt,
    createdAt: new Date().toISOString(),
  });
  await refreshStatus(scope, signal.matchKey);
  revalidatePath("/mentor", "layout");
  return ok({ feedbackId: id });
}

export async function undoReview(signalId: string): Promise<ActionResult<null>> {
  const scope = await mentorScope();
  if (!scope) return forbidden();
  const input = undoReviewSchema.safeParse({ signalId });
  if (!input.success) return invalid(input.error);
  const signal = await cohortSignal(scope, input.data.signalId);
  if (!signal) return notFound();
  const latest = (
    await scope.db
      .select()
      .from(t.signalFeedback)
      .where(and(eq(t.signalFeedback.matchKey, signal.matchKey), isNull(t.signalFeedback.revokedAt)))
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!latest) return notFound();
  await scope.db
    .update(t.signalFeedback)
    .set({ revokedAt: new Date().toISOString() })
    .where(eq(t.signalFeedback.id, latest.id));
  await refreshStatus(scope, signal.matchKey);
  revalidatePath("/mentor", "layout");
  return ok(null);
}

export async function markGroupDone(
  topicId: string,
  misconceptionCode: string,
): Promise<ActionResult<{ count: number }>> {
  const scope = await mentorScope();
  if (!scope) return forbidden();
  const input = markGroupDoneSchema.safeParse({ topicId, misconceptionCode });
  if (!input.success) return invalid(input.error);
  const group = (await groupsOf(scope)).find(
    (g) => g.topicId === input.data.topicId && g.code === input.data.misconceptionCode,
  );
  if (!group) return notFound();
  if (group.done) return ok({ count: 0 });
  const createdAt = new Date().toISOString();
  for (const member of group.members) {
    const matchKey = `${member.studentId}:${group.topicId}:D4`;
    const signalId = `sig_${scope.version.id}_${matchKey}`;
    const signal = await cohortSignal(scope, signalId);
    await scope.db.insert(t.signalFeedback).values({
      id: newId("fb"),
      signalId,
      matchKey,
      mentorId: scope.mentorId,
      verdict: "done",
      sptSnapshot: signal?.spt ?? null,
      createdAt,
    });
    await refreshStatus(scope, matchKey);
  }
  revalidatePath("/mentor", "layout");
  return ok({ count: group.members.length });
}

export async function approveFamilySummary(
  studentId: string,
  text: string,
): Promise<ActionResult<{ token: string; url: string; expiresAt: string }>> {
  const scope = await mentorScope();
  if (!scope) return forbidden();
  const input = approveFamilySummarySchema.safeParse({ studentId, text });
  if (!input.success) return invalid(input.error);
  const user = scope.members.get(input.data.studentId);
  if (!user || user.kind === "fixture") return notFound();

  const now = new Date();
  const week = weekOf(now);
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(now.getTime() + 7 * 86_400_000).toISOString();
  const { draft } = await buildDraft(scope, user.id);
  await scope.db.transaction(async (tx) => {
    // One live link per student and week: approving again replaces it.
    await tx
      .delete(t.familySummaries)
      .where(and(eq(t.familySummaries.studentId, user.id), eq(t.familySummaries.weekOf, week)));
    await tx.insert(t.familySummaries).values({
      id: newId("fam"),
      studentId: user.id,
      weekOf: week,
      draft,
      finalText: input.data.text,
      token,
      approvedBy: scope.mentorId,
      approvedAt: now.toISOString(),
      expiresAt,
    });
  });
  revalidatePath("/mentor/family", "layout");
  const url = `${process.env.APP_BASE_URL || "http://localhost:3000"}/family/${token}`;
  return ok({ token, url, expiresAt });
}
