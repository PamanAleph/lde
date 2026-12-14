import { describe, expect, it } from "vitest";
import { approveFamilySummarySchema } from "@/features/mentor/schema";
import { DEFAULT_RULES, ruleConfigSchema } from "@/shared/config";
import { bannedTerms } from "@/shared/domain";
import { clientEventSchema, eventBatchSchema, type ClientEvent } from "@/shared/events";

const answer: ClientEvent = {
  eventId: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
  studentId: "stu_raka",
  sessionId: "ses_1",
  seq: 1,
  clientTs: "2026-12-14T08:00:00.000Z",
  monoMs: 1200.5,
  appVersion: "0.1.0",
  type: "answer_submitted",
  payload: { questionId: "q1", optionId: "o1" },
};

describe("event schema", () => {
  it("accepts a valid event", () => {
    expect(clientEventSchema.parse(answer)).toEqual(answer);
  });

  it("rejects a client-supplied isCorrect and unknown types", () => {
    const forged = { ...answer, payload: { ...answer.payload, isCorrect: true } };
    expect(clientEventSchema.safeParse(forged).success).toBe(false);
    expect(clientEventSchema.safeParse({ ...answer, type: "confidence_rated" }).success).toBe(false);
  });

  it("limits a batch to 1..50", () => {
    const batch = (n: number) => ({ events: Array.from({ length: n }, () => answer) });
    expect(eventBatchSchema.safeParse(batch(0)).success).toBe(false);
    expect(eventBatchSchema.safeParse(batch(50)).success).toBe(true);
    expect(eventBatchSchema.safeParse(batch(51)).success).toBe(false);
  });
});

describe("rule config", () => {
  it("accepts the defaults, including d4.minShareCount", () => {
    expect(ruleConfigSchema.parse(DEFAULT_RULES).d4.minShareCount).toBe(2);
  });
});

describe("family text", () => {
  it("finds banned terms case-insensitively, D-codes as whole words", () => {
    expect(bannedTerms("Sering Menebak (d1)")).toEqual(["menebak", "D1"]);
    expect(bannedTerms("Kode AD12 bukan istilah")).toEqual([]);
  });

  it("blocks approval of banned text", () => {
    expect(approveFamilySummarySchema.safeParse({ studentId: "s", text: "Peringkat 1" }).success).toBe(false);
  });
});
