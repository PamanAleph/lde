"use server";

import type { ActionResult } from "@/shared/domain";

/** Purges guests older than 24 h, creates a guest in the demo cohort, sets the student cookie. */
export async function startGuest(): Promise<ActionResult<{ examId: string }>> {
  throw new Error("not implemented");
}
