import { z } from "zod";
import { ruleConfigSchema } from "@/shared/config";

export const previewRuleVersionSchema = z.strictObject({ config: ruleConfigSchema });

export const createRuleVersionSchema = z.strictObject({
  config: ruleConfigSchema,
  note: z.string().trim().min(1).max(500),
});

export const recomputeSchema = z.strictObject({ ruleVersionId: z.string().min(1) });
