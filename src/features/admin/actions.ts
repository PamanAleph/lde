"use server";

import type { RuleConfig } from "@/shared/config";
import type { ActionResult } from "@/shared/domain";
import type { RulePreview } from "./types";

export async function previewRuleVersion(config: RuleConfig): Promise<ActionResult<RulePreview>> {
  throw new Error("not implemented");
}

export async function createRuleVersion(
  config: RuleConfig,
  note: string,
): Promise<ActionResult<{ id: string; label: string }>> {
  throw new Error("not implemented");
}

export async function recomputeNow(
  ruleVersionId: string,
): Promise<ActionResult<{ sessions: number; signals: number; ms: number }>> {
  throw new Error("not implemented");
}
