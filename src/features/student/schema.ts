import { z } from "zod";

export const startSessionSchema = z.strictObject({ examId: z.string().min(1) });

export const respondToFlagSchema = z.strictObject({
  flagId: z.string().min(1),
  text: z.string().trim().max(500),
  reason: z.enum(["tidak_menebak", "salah_klik", "label_tidak_tepat", "lainnya"]).optional(),
});
