"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { ActionResult } from "@/shared/domain";
import { invalid, notFound, ok } from "@/shared/domain/result";
import { familyTokenSchema } from "./schema";

export async function markRead(token: string): Promise<ActionResult<null>> {
  const input = familyTokenSchema.safeParse({ token });
  if (!input.success) return invalid(input.error);
  const db = await getDb();
  const live = and(
    eq(t.familySummaries.token, input.data.token),
    gt(t.familySummaries.expiresAt, new Date().toISOString()),
  );
  const [row] = await db.select().from(t.familySummaries).where(live);
  if (!row) return notFound();
  await db
    .update(t.familySummaries)
    .set({ readAt: new Date().toISOString() })
    .where(and(live, isNull(t.familySummaries.readAt)));
  revalidatePath(`/family/${input.data.token}`);
  return ok(null);
}
