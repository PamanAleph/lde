"use server";

import type { ActionResult } from "@/shared/domain";

export async function markRead(token: string): Promise<ActionResult<null>> {
  throw new Error("not implemented");
}
