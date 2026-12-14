"use server";

import type { ActionResult, Verdict } from "@/shared/domain";

export async function reviewSignal(
  signalId: string,
  verdict: Verdict,
  note?: string,
): Promise<ActionResult<{ feedbackId: string }>> {
  throw new Error("not implemented");
}

export async function undoReview(signalId: string): Promise<ActionResult<null>> {
  throw new Error("not implemented");
}

export async function markGroupDone(
  topicId: string,
  misconceptionCode: string,
): Promise<ActionResult<{ count: number }>> {
  throw new Error("not implemented");
}

export async function approveFamilySummary(
  studentId: string,
  text: string,
): Promise<ActionResult<{ token: string; url: string; expiresAt: string }>> {
  throw new Error("not implemented");
}
