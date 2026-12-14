import { z } from "zod";
import type { EndReason } from "@/shared/domain";

type Envelope = {
  eventId: string; // ULID
  studentId: string;
  sessionId: string;
  seq: number;
  clientTs: string;
  monoMs: number;
  appVersion: string;
};

export type ClientEvent = Envelope &
  (
    | { type: "session_start"; payload: { examId: string; mode: "latihan" | "tryout"; timeLimitSec: number } }
    | { type: "session_end"; payload: { reason: EndReason } }
    | {
        type: "question_shown";
        payload: { questionId: string; questionVersion: number; optionOrder: string[]; position: number /* 1-based */ };
      }
    | {
        type: "option_selected";
        payload: {
          questionId: string;
          optionId: string;
          displayIndex: number; // 0-based
          selectionIndex: number; // 1-based
        };
      }
    | { type: "answer_submitted"; payload: { questionId: string; optionId: string } }
    | { type: "focus_lost"; payload: { questionId: string } }
    | { type: "focus_regained"; payload: { questionId: string; awayMs: number } }
    | { type: "help_opened"; payload: { questionId: string; helpType: "petunjuk" | "pembahasan" } }
    | { type: "question_skipped"; payload: { questionId: string } }
    | { type: "question_revisited"; payload: { questionId: string } }
  );

export type EventType = ClientEvent["type"];

export type StoredEvent = (
  | Exclude<ClientEvent, { type: "answer_submitted" }>
  | (Extract<ClientEvent, { type: "answer_submitted" }> & { payload: { isCorrect: boolean } })
) & { serverTs: string };

export const MAX_BATCH = 50;

const id = z.string().min(1);

const envelope = {
  eventId: z.ulid(),
  studentId: id,
  sessionId: id,
  seq: z.int().min(1),
  clientTs: z.iso.datetime(),
  monoMs: z.number().min(0),
  appVersion: id,
};

// Strict objects: no data beyond the listed fields is accepted.
function event<T extends EventType, P extends z.ZodRawShape>(type: T, payload: P) {
  return z.strictObject({ ...envelope, type: z.literal(type), payload: z.strictObject(payload) });
}

export const clientEventSchema = z.discriminatedUnion("type", [
  event("session_start", { examId: id, mode: z.enum(["latihan", "tryout"]), timeLimitSec: z.int().positive() }),
  event("session_end", { reason: z.enum(["selesai", "waktu_habis", "ditinggalkan"]) }),
  event("question_shown", {
    questionId: id,
    questionVersion: z.int().min(1),
    optionOrder: z.array(id).min(2).max(5),
    position: z.int().min(1),
  }),
  event("option_selected", {
    questionId: id,
    optionId: id,
    displayIndex: z.int().min(0),
    selectionIndex: z.int().min(1),
  }),
  event("answer_submitted", { questionId: id, optionId: id }),
  event("focus_lost", { questionId: id }),
  event("focus_regained", { questionId: id, awayMs: z.number().min(0) }),
  event("help_opened", { questionId: id, helpType: z.enum(["petunjuk", "pembahasan"]) }),
  event("question_skipped", { questionId: id }),
  event("question_revisited", { questionId: id }),
]) satisfies z.ZodType<ClientEvent>;

export const eventBatchSchema = z.strictObject({
  events: z.array(clientEventSchema).min(1).max(MAX_BATCH),
}) satisfies z.ZodType<{ events: ClientEvent[] }>;
