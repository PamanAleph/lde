import { z } from "zod";
import { bannedTerms } from "@/shared/domain";

const id = z.string().min(1);

export const queueFilterSchema = z.strictObject({
  kind: z.enum(["D1", "D1_VERIFY", "D2", "D3", "D4", "WEAK"]).optional(),
  topicId: id.optional(),
});

export const feedQuerySchema = z.strictObject({ since: z.iso.datetime() });

export const reviewSignalSchema = z.strictObject({
  signalId: id,
  verdict: z.enum(["agree", "disagree", "wrong_label", "done"]),
  note: z.string().trim().max(500).optional(),
});

export const undoReviewSchema = z.strictObject({ signalId: id });

export const markGroupDoneSchema = z.strictObject({ topicId: id, misconceptionCode: id });

// Over FAMILY_MAX_CHARS only warns in the UI, so it is not the hard limit here.
export const approveFamilySummarySchema = z.strictObject({
  studentId: id,
  text: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine((text) => bannedTerms(text).length === 0, { message: "Teks memuat istilah yang tidak boleh dipakai" }),
});
