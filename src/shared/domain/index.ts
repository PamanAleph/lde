export type Role = "student" | "mentor" | "author" | "admin";
export type Segment = "mastered" | "slow" | "growing" | "weak" | "insufficient";
export type Confidence = "low" | "medium" | "high";
export type FlagKind = "D1" | "D1_VERIFY" | "D2" | "D3" | "D4";
/** WEAK = "Belum paham" segment with no flag. */
export type SignalKind = FlagKind | "WEAK";
export type Verdict = "agree" | "disagree" | "wrong_label" | "done";
export type QuestionStatus = "draf" | "ditinjau" | "kalibrasi" | "aktif" | "ditandai" | "pensiun";
export type D5Code = "trap" | "confusing" | "negative_discrimination" | "label_off" | "time_consuming";
export type EndReason = "selesai" | "waktu_habis" | "ditinggalkan";

export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: "forbidden" | "not_found" | "invalid" | "conflict";
        message: string;
        fields?: Record<string, string>;
      };
    };

export const SEGMENT_LABEL: Record<"mentor" | "student", Record<Segment, string>> = {
  mentor: {
    mastered: "Menguasai",
    slow: "Paham tapi lambat",
    growing: "Berkembang",
    weak: "Belum paham",
    insufficient: "Belum cukup data",
  },
  student: {
    mastered: "Sudah kuat",
    slow: "Paham, latih kecepatan",
    growing: "Sedang berkembang",
    weak: "Perlu dipelajari ulang",
    insufficient: "Belum cukup latihan",
  },
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  low: "belum cukup data",
  medium: "perkiraan",
  high: "tinggi",
};

/** Mentor screens only. */
export const KIND_LABEL: Record<SignalKind, string> = {
  D1: "Kemungkinan menebak",
  D1_VERIFY: "Perlu dicek mentor",
  D2: "Ragu-ragu",
  D3: "Paham tapi lambat",
  D4: "Miskonsepsi dominan",
  WEAK: "Belum paham",
};

export const FAMILY_BANNED: readonly string[] = [
  "miskonsepsi",
  "menebak",
  "belum paham",
  "D1",
  "D2",
  "D3",
  "D4",
  "ragu-ragu",
  "peringkat",
];

export const FAMILY_MAX_CHARS = 320;

/** Banned terms present in `text`, case-insensitive. D-codes match whole words only. */
export function bannedTerms(text: string): string[] {
  const lower = text.toLowerCase();
  return FAMILY_BANNED.filter((term) =>
    /^D\d$/.test(term) ? new RegExp(`\\b${term}\\b`, "i").test(text) : lower.includes(term),
  );
}
