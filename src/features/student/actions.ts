"use server";

import type { ActionResult } from "@/shared/domain";
import type { ResponseReason, SessionView } from "./types";

export async function startSession(examId: string): Promise<ActionResult<SessionView>> {
  throw new Error("not implemented");
}

export async function respondToFlag(
  flagId: string,
  text: string,
  reason?: ResponseReason,
): Promise<ActionResult<{ id: string }>> {
  throw new Error("not implemented");
}
