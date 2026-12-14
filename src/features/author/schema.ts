import { z } from "zod";
import type { SaveQuestionInput } from "./types";

const id = z.string().min(1);
const text = z.string().trim().min(1).max(2000);
const status = z.enum(["draf", "ditinjau", "kalibrasi", "aktif", "ditandai", "pensiun"]);

export const bankFilterSchema = z.strictObject({ status: status.optional(), topicId: id.optional() });

export const saveQuestionSchema: z.ZodType<SaveQuestionInput> = z.strictObject({
  id: id.optional(),
  text,
  hint: text,
  explanation: text,
  subtopicId: id,
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  expectedSec: z.int().positive(),
  options: z
    .array(z.strictObject({ text, isCorrect: z.boolean(), misconceptionId: id.nullable() }))
    .min(2)
    .max(5)
    .refine((options) => options.filter((o) => o.isCorrect).length === 1, {
      message: "Harus ada tepat satu jawaban benar",
    })
    .refine((options) => options.every((o) => o.isCorrect || o.misconceptionId !== null), {
      message: "Setiap jawaban salah wajib punya tag miskonsepsi",
    }),
});

export const setQuestionStatusSchema = z.strictObject({ id, status });

export const saveExamSchema = z.strictObject({
  examId: id,
  timeLimitSec: z.int().positive(),
  questionIds: z
    .array(id)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, { message: "Soal tidak boleh ganda" }),
});
