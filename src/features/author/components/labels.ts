import type { D5Code, QuestionStatus } from "@/shared/domain";
import type { Level } from "../types";

export const STATUSES: QuestionStatus[] = ["draf", "ditinjau", "kalibrasi", "aktif", "ditandai", "pensiun"];
export const LEVEL: Record<Level, string> = { 1: "mudah", 2: "sedang", 3: "sulit" };
export const D5_LABEL: Record<D5Code, string> = {
  trap: "Jebakan",
  confusing: "Membingungkan",
  negative_discrimination: "Daya pembeda negatif",
  label_off: "Label meleset",
  time_consuming: "Memakan waktu",
};
