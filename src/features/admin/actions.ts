"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/shared/auth";
import type { RuleConfig } from "@/shared/config";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { ActionResult, SignalKind } from "@/shared/domain";
import { forbidden, invalid, notFound, ok } from "@/shared/domain/result";
import { activeRuleVersion, newId, previewCounts, recompute } from "@/shared/pipeline";
import { createRuleVersionSchema, previewRuleVersionSchema, recomputeSchema } from "./schema";
import type { RulePreview } from "./types";

const admin = async () => {
  const user = await getSession();
  return user?.role === "admin" ? user : null;
};

export async function previewRuleVersion(config: RuleConfig): Promise<ActionResult<RulePreview>> {
  if (!(await admin())) return forbidden();
  const input = previewRuleVersionSchema.safeParse({ config });
  if (!input.success) return invalid(input.error);
  // Both sides are computed the same way, in memory, so the difference is the config's alone.
  const current = await previewCounts((await activeRuleVersion()).config);
  const draft = await previewCounts(input.data.config);
  return ok({
    rows: (Object.keys(current) as SignalKind[]).map((kind) => ({
      kind,
      current: current[kind],
      draft: draft[kind],
      delta: draft[kind] - current[kind],
    })),
  });
}

export async function createRuleVersion(
  config: RuleConfig,
  note: string,
): Promise<ActionResult<{ id: string; label: string }>> {
  const user = await admin();
  if (!user) return forbidden();
  const input = createRuleVersionSchema.safeParse({ config, note });
  if (!input.success) return invalid(input.error);
  const db = await getDb();
  const label = `v${(await db.select({ id: t.ruleVersions.id }).from(t.ruleVersions)).length + 1}`;
  const id = newId("rv");
  await db.insert(t.ruleVersions).values({
    id,
    label,
    config: input.data.config,
    note: input.data.note,
    createdBy: user.userId,
    createdAt: new Date().toISOString(),
  });
  revalidatePath("/admin", "layout");
  return ok({ id, label });
}

export async function recomputeNow(
  ruleVersionId: string,
): Promise<ActionResult<{ sessions: number; signals: number; ms: number }>> {
  if (!(await admin())) return forbidden();
  const input = recomputeSchema.safeParse({ ruleVersionId });
  if (!input.success) return invalid(input.error);
  const db = await getDb();
  const versions = await db.select({ id: t.ruleVersions.id }).from(t.ruleVersions);
  if (!versions.some((v) => v.id === input.data.ruleVersionId)) return notFound();
  const result = await recompute(input.data.ruleVersionId);
  revalidatePath("/admin", "layout");
  return ok(result);
}
