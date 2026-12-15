import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, type RuleConfig } from "@/shared/config";
import { d5Checks, processSession, selectQueue, signalStatus, type ItemStat } from "@/shared/engine";
import { confidenceOf, fluency, priorityOf, segmentOf } from "@/shared/engine/scores";
import { config, question, run, runOne, sessionEvents, type Answer } from "./engine-fixtures";

const qs = (n: number, over: Parameters<typeof question>[1] = {}, prefix = "q") =>
  Array.from({ length: n }, (_, i) => question(`${prefix}${i}`, over));
type Result = ReturnType<typeof runOne>;
const kinds = (r: Result) => r.flags.map((f) => f.kind).sort();

describe("time", () => {
  it("subtracts time away from the monotonic clock", () => {
    const [a] = runOne([{ q: question("q"), pick: true, sec: 30, away: 25 }]).answers;
    expect(a.activeSec).toBeCloseTo(30, 3);
    expect(a.ratioRaw).toBeCloseTo(30 / 40, 3);
  });

  it("freezes the answer at its first submit", () => {
    const [first, second] = [question("a"), question("b")];
    const events = sessionEvents("s", 1, [
      { q: first, pick: 0, sec: 30 },
      { q: second, pick: true, sec: 30 },
    ]);
    const last = events.at(-1)!;
    const late = (seq: number, type: string, payload: object) =>
      ({ ...last, eventId: `late${seq}`, seq: last.seq + seq, monoMs: last.monoMs + seq * 1000, type, payload }) as never;
    const after = [
      late(1, "question_revisited", { questionId: "a" }),
      late(2, "help_opened", { questionId: "a", helpType: "petunjuk" }),
      late(3, "focus_regained", { questionId: "a", awayMs: 20_000 }),
      late(4, "option_selected", { questionId: "a", optionId: "a_ok", displayIndex: 0, selectionIndex: 2 }),
      late(5, "answer_submitted", { questionId: "a", optionId: "a_ok", isCorrect: true }),
    ];
    const [a] = run([[...events, ...after]], [first, second]).answers;
    expect(a).toMatchObject({ isCorrect: false, helpUsed: false, changes: 0, optionId: "a_w0" });
    expect(a.activeSec).toBeCloseTo(30, 3);
  });

  it("leaves a gap while the page was closed out of the answering time", () => {
    // Reload at 6 s: monoMs keeps running through the 60 s gap, then focus_lost / focus_regained cover it.
    const q = question("q");
    const [shown] = sessionEvents("s", 1, [{ q, pick: true, sec: 70, away: 0 }]);
    const base = (seq: number, mono: number, type: string, payload: object) =>
      ({ ...shown, eventId: `r${seq}`, seq, monoMs: mono, type, payload }) as never;
    const events = [
      shown,
      base(2, 6000, "focus_lost", { questionId: "q" }),
      base(3, 66_000, "focus_regained", { questionId: "q", awayMs: 60_000 }),
      base(4, 71_000, "answer_submitted", { questionId: "q", optionId: "q_ok", isCorrect: true }),
    ];
    const [a] = run([events], [q]).answers;
    expect(a.activeSec).toBeCloseTo((71_000 - shown.monoMs - 60_000) / 1000, 3);
    expect(a.disrupted).toBe(false);
    // A gap longer than the clock covers never gives negative time.
    events[2] = base(3, 7000, "focus_regained", { questionId: "q", awayMs: 600_000 });
    expect(run([events], [q]).answers[0].activeSec).toBe(0);
    // A question_shown repeated after the reload does not restart the clock.
    const again = [events[0], events[1], base(5, 66_000, "question_shown", { questionId: "q", questionVersion: 1, optionOrder: (shown.payload as { optionOrder: string[] }).optionOrder, position: 1 }), base(3, 66_001, "focus_regained", { questionId: "q", awayMs: 60_000 }), events[3]];
    expect(run([again], [q]).answers[0].activeSec).toBeCloseTo((71_000 - shown.monoMs - 60_000) / 1000, 3);
  });

  it("keeps exactly 5x the median and cuts anything above, marked disrupted", () => {
    const [at] = runOne([{ q: question("q"), pick: true, sec: 200 }]).answers;
    expect([at.activeSec, at.disrupted]).toEqual([200, false]);
    const [over] = runOne([{ q: question("q"), pick: true, sec: 201 }]).answers;
    expect([over.activeSec, over.disrupted]).toEqual([200, true]);
  });

  it("divides by the student's own median on medium and hard questions", () => {
    const [easy, medium, hard] = [question("e", { difficulty: 1 }), question("m"), question("h", { difficulty: 3 })];
    const r = runOne([
      { q: easy, pick: true, sec: 80 },
      { q: medium, pick: true, sec: 80 },
      { q: hard, pick: true, sec: 80 },
    ]);
    expect(r.answers.map((a) => a.ratioAdj)).toEqual([1, 1, 1]);
  });

  it("uses the item median and zTime from 30 answers, expectedSec before that", () => {
    const q = question("q");
    const sessions = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        sessionEvents(`ses${i}`, 1, [{ q, pick: true, sec: i % 2 ? 20 : 30 }], `s${i}`),
      );
    const below = run(sessions(29), [q]).answers[0];
    expect([below.ratioRaw, below.zTime]).toEqual([0.75, null]);
    const at = run(sessions(30), [q]).answers[0];
    expect(at.ratioRaw).toBeCloseTo(30 / 25, 3);
    expect(at.zTime).not.toBeNull();
  });

  it("gives the same result for one session as a full recompute", () => {
    const questions = qs(6);
    const first = sessionEvents(
      "a",
      1,
      questions.map((q) => ({ q, pick: true as const })),
    );
    const second = sessionEvents(
      "b",
      2,
      questions.map((q) => ({ q, pick: 0, sec: 20 })),
    );
    const all = run([first, second], questions);
    const incremental = processSession({
      events: second,
      questions,
      history: run([first], questions).answers,
      itemStats: [],
      config: config(),
    });
    expect(incremental.signals).toEqual(all.signals);
    expect(incremental.topicScores).toEqual(all.topicScores);
  });
});

describe("candidates", () => {
  const candidate = (sec: number, expectedSec: number, wordCount: number) => {
    const filler = qs(8, { expectedSec }, "f").map((q) => ({ q, pick: true as const, sec: expectedSec }));
    const fast = qs(3, { expectedSec, wordCount, difficulty: 3 }, "x").map((q) => ({ q, pick: 0, sec }));
    return kinds(runOne([...filler, ...fast])).includes("D1");
  };

  it("counts answers under the reading floor (words / 6 per second)", () => {
    // 60 words = 10 s floor; the ratio stays above 0.3.
    expect(candidate(9.9, 20, 60)).toBe(true);
    expect(candidate(10, 20, 60)).toBe(false);
  });

  it("counts answers with an adjusted ratio under 0.3", () => {
    expect(candidate(11.9, 40, 12)).toBe(true);
    expect(candidate(12, 40, 12)).toBe(false);
  });
});

/** 6 medium normal answers, then 6 hard of which `fast` are very fast. */
function guessing(o: { fast: number; fastCorrect: number; positions?: number[] }) {
  const medium = qs(6, {}, "m");
  const hard = qs(6, { difficulty: 3 }, "h");
  const answers: Answer[] = [
    ...medium.map((q) => ({ q, pick: true as const })),
    ...hard.slice(o.fast).map((q) => ({ q, pick: true as const })),
    ...hard.slice(0, o.fast).map((q, i) => ({
      q,
      pick: i < o.fastCorrect ? (true as const) : i % 3,
      sec: 1,
      position: o.positions?.[i] ?? 0,
    })),
  ];
  return runOne(answers);
}
const d1 = (r: Result) => r.flags.find((f) => f.kind === "D1");
const met = (r: Result) => d1(r)!.evidence.checks.slice(1).map((c) => c.met);

describe("D1 guessing", () => {
  it("is raised at 3 candidates in a session and not at 2", () => {
    expect(d1(guessing({ fast: 3, fastCorrect: 0 }))).toBeDefined();
    expect(d1(guessing({ fast: 2, fastCorrect: 0 }))).toBeUndefined();
  });

  it("evidence 1: fast accuracy near chance and below normal accuracy", () => {
    // chance 0.25 + 0.15 = 0.40
    expect(met(guessing({ fast: 5, fastCorrect: 2 }))).toEqual([true, true, true]);
    // Near chance but not below the normal answers: all of those are wrong too.
    const normal = qs(6, {}, "m").map((q, i) => ({ q, pick: i % 3 }));
    const fast = qs(3, { difficulty: 3 }, "x").map((q) => ({ q, pick: 0, sec: 1, position: 0 }));
    expect(met(runOne([...normal, ...fast]))[0]).toBe(false);
  });

  it("evidence 2: hard questions not slower than medium ones", () => {
    expect(met(guessing({ fast: 4, fastCorrect: 0 }))[1]).toBe(true);
    const medium = qs(6, {}, "m").map((q) => ({ q, pick: true as const, sec: 10, position: 1 }));
    const fast = qs(3, { difficulty: 3 }, "x").map((q) => ({ q, pick: 0, sec: 2, position: 0 }));
    const slow = qs(4, { difficulty: 3 }, "h").map((q) => ({ q, pick: true as const, sec: 60 }));
    expect(met(runOne([...medium, ...fast, ...slow]))).toEqual([true, false, true]);
  });

  it("evidence 3: one display position in at least 50% of candidates", () => {
    expect(met(guessing({ fast: 4, fastCorrect: 0, positions: [0, 0, 1, 2] }))[2]).toBe(true);
    expect(met(guessing({ fast: 5, fastCorrect: 0, positions: [0, 0, 1, 2, 3] }))[2]).toBe(false);
  });

  it("needs 2 of 3 evidences, so speed alone is never enough", () => {
    // Accurate-ish (2 of 4) and spread over positions: only the time evidence holds.
    expect(d1(guessing({ fast: 4, fastCorrect: 2, positions: [0, 1, 2, 3] }))).toBeUndefined();
    expect(d1(guessing({ fast: 4, fastCorrect: 0, positions: [0, 1, 2, 3] }))).toBeDefined();
  });

  it("asks the mentor to check fast, correct, hard answers instead", () => {
    expect(kinds(guessing({ fast: 5, fastCorrect: 3 }))).toEqual(["D1_VERIFY"]);
    expect(kinds(guessing({ fast: 5, fastCorrect: 2 }))).toContain("D1");
    expect(kinds(guessing({ fast: 5, fastCorrect: 2 }))).not.toContain("D1_VERIFY");
  });

  it("ignores easy and kalibrasi questions", () => {
    for (const over of [{ difficulty: 1 as const }, { status: "kalibrasi" as const }]) {
      const normal = qs(6, {}, "m").map((q) => ({ q, pick: true as const }));
      const fast = qs(5, over, "x").map((q) => ({ q, pick: true as const, sec: 1 }));
      const r = runOne([...normal, ...fast]);
      expect(kinds(r)).not.toContain("D1");
      expect(kinds(r)).not.toContain("D1_VERIFY");
    }
  });
});

describe("D2 hesitation", () => {
  const many = (total: number, harmful: number, helpful = 0) =>
    runOne(
      qs(total).map((q, i): Answer => {
        if (i < harmful) return { q, pick: 0, before: [true, 1] };
        if (i < harmful + helpful) return { q, pick: true, before: [0, 1] };
        return { q, pick: true };
      }),
    );

  it("is raised at 30% changed answers and not below", () => {
    expect(kinds(many(10, 3))).toContain("D2");
    expect(kinds(many(10, 2))).not.toContain("D2");
  });

  it("needs two changes, not one", () => {
    const r = runOne(qs(10).map((q, i) => (i < 5 ? { q, pick: 0, before: [true] } : { q, pick: true as const })));
    expect(kinds(r)).not.toContain("D2");
  });

  it("only signals a harmful advantage, below -0.10", () => {
    // 11 harmful and 9 helpful of 20 changed: -0.10, neutral. 12 and 8: -0.20.
    expect(kinds(many(20, 11, 9))).not.toContain("D2");
    expect(kinds(many(20, 12, 8))).toContain("D2");
    expect(many(10, 0, 5).signals).toEqual([]);
  });
});

describe("D3 slow", () => {
  // 10 slow answers against 21 normal ones elsewhere, so the own median stays 1.
  const slow = (ratio: number, correct: number) => {
    const normal = qs(21, { topicId: "top2", subtopicId: "sub2" }, "n").map((q) => ({
      q,
      pick: true as const,
      sec: 40,
    }));
    const mine = qs(10).map((q, i) => ({ q, pick: i < correct ? (true as const) : i % 3, sec: 40 * ratio }));
    return runOne([...normal, ...mine]).flags.filter((f) => f.kind === "D3").length;
  };

  it("needs a median adjusted ratio above 1.5", () => {
    expect(slow(1.51, 10)).toBe(1);
    expect(slow(1.5, 10)).toBe(0);
  });

  it("needs weighted accuracy of at least 0.80", () => {
    expect(slow(2, 8)).toBe(1);
    expect(slow(2, 7)).toBe(0);
  });
});

describe("D4 misconception", () => {
  /** `picks` = wrong option index per wrong answer; the rest are correct. */
  const d4 = (picks: number[], total = 12) =>
    runOne(qs(total).map((q, i) => ({ q, pick: i < picks.length ? picks[i] : (true as const) }))).flags.find(
      (f) => f.kind === "D4",
    );

  it("is raised by the same tag 3 times", () => {
    expect(d4([0, 0, 0, 1, 1, 2, 2])?.evidence.code).toBe("tag_a");
    expect(d4([0, 0, 1, 1, 2])).toBeUndefined();
  });

  it("is raised by half of the wrong answers, with at least 2", () => {
    expect(d4([0, 0, 1, 2])?.evidence.answerIds).toHaveLength(2);
    expect(d4([0])).toBeUndefined();
    expect(d4([0, 0, 1, 1, 2])).toBeUndefined();
  });

  it("needs 5 answers in the topic, as do D1 to D3", () => {
    expect(d4([0, 0, 0], 4)).toBeUndefined();
    expect(d4([0, 0, 0], 5)).toBeDefined();
  });

  it("ignores kalibrasi questions, for D4 and weakness", () => {
    const r = runOne(qs(6, { status: "kalibrasi" }).map((q) => ({ q, pick: 0 })));
    expect(r.flags).toEqual([]);
    expect(r.signals).toEqual([]);
  });

  it("takes its thresholds from the config argument", () => {
    const answers = qs(12).map((q, i) => ({ q, pick: i < 3 ? 0 : (true as const) }));
    const strict: RuleConfig = { ...DEFAULT_RULES, d4: { minRepeats: 4, shareOfWrong: 1, minShareCount: 4 } };
    expect(runOne(answers).flags).toHaveLength(1);
    expect(runOne(answers, strict).flags).toHaveLength(0);
  });
});

describe("SPT", () => {
  it("combines A, K, S, P and B with the configured weights", () => {
    const questions = qs(4);
    const first = sessionEvents(
      "a",
      1,
      questions.map((q, i) => ({ q, pick: i < 2 ? (true as const) : 0, help: i === 0 })),
    );
    const second = sessionEvents(
      "b",
      2,
      questions.map((q, i) => ({ q, pick: i < 3 ? (true as const) : 0 })),
    );
    const score = run([first, second], questions).topicScores.find((s) => s.topicId === "top1")!;
    const old = 0.5 ** (1 / 6);
    expect(score.a).toBeCloseTo((2 * old + 3) / (4 * old + 4), 6); // weighted by recency
    expect(score.k).toBe(1);
    expect(score.s).toBeCloseTo(1 - 0.125, 6); // sd of 0.5 and 0.75
    expect(score.p).toBeCloseTo(0.5, 6); // two earlier misses retried, one now right
    expect(score.b).toBeCloseTo(7 / 8, 6);
    expect(score.spt).toBeCloseTo(
      100 * (0.6 * score.a + 0.15 * score.k + 0.1 * score.s + 0.1 * score.p + 0.05 * score.b),
      6,
    );
  });

  it("weights difficulty 0.6 / 1.0 / 1.4", () => {
    const r = runOne([
      { q: question("e", { difficulty: 1 }), pick: true },
      { q: question("h", { difficulty: 3 }), pick: 0 },
    ]);
    expect(r.topicScores[0].a).toBeCloseTo(0.3, 6);
  });

  it("halves the reliability of fast answers no better than chance", () => {
    const normal = qs(4, {}, "m").map((q) => ({ q, pick: true as const }));
    const fast = qs(2, {}, "x").map((q) => ({ q, pick: 0, sec: 1 }));
    expect(runOne([...normal, ...fast]).topicScores[0].a).toBeCloseTo(4 / 5, 6);
  });

  it("falls back to A for recovery with no retry", () => {
    const r = runOne(qs(4).map((q, i) => ({ q, pick: i < 1 ? (true as const) : 0 })));
    expect(r.topicScores[0].p).toBe(r.topicScores[0].a);
  });

  it("maps the time ratio to fluency linearly from 1 to 2.5", () => {
    expect([0.5, 1, 1.75, 2.5].map((r) => fluency(r, config()))).toEqual([1, 1, 0.5, 0]);
  });
});

describe("confidence, segments, priority", () => {
  it("bands by answers, nEff and sessions", () => {
    const c = config();
    expect(confidenceOf(4, 5, 1, c)).toBe("low");
    expect(confidenceOf(5, 4.9, 1, c)).toBe("low");
    expect(confidenceOf(5, 5, 1, c)).toBe("medium");
    expect(confidenceOf(20, 11.9, 3, c)).toBe("medium");
    expect(confidenceOf(20, 12, 2, c)).toBe("medium");
    expect(confidenceOf(12, 12, 3, c)).toBe("high");
  });

  it("segments at 80, 50 and ratio 1.5", () => {
    const c = config();
    expect(segmentOf(80, 1.5, "medium", c)).toBe("mastered");
    expect(segmentOf(80, 1.51, "medium", c)).toBe("slow");
    expect(segmentOf(79.9, 1, "medium", c)).toBe("growing");
    expect(segmentOf(50, 1, "medium", c)).toBe("growing");
    expect(segmentOf(49.9, 1, "medium", c)).toBe("weak");
    expect(segmentOf(90, 1, "low", c)).toBe("insufficient");
  });

  it("priority = weight x gap to 80 x confidence x urgency", () => {
    expect(priorityOf(1.2, 60, "medium", config()).value).toBeCloseTo(1.2 * 20 * 0.7, 6);
    expect(priorityOf(1, 85, "high", config()).value).toBe(0);
  });

  it("raises WEAK only when there is no other flag", () => {
    const answers = qs(9).map((q, i) => ({ q, pick: i < 1 ? (true as const) : i % 3 }));
    expect(runOne(answers).signals.map((s) => s.kind)).toEqual(["D4"]);
    const rules = { ...DEFAULT_RULES, d4: { minRepeats: 9, shareOfWrong: 1, minShareCount: 9 } };
    expect(runOne(answers, rules).signals.map((s) => s.kind)).toEqual(["WEAK"]);
  });

  it("gives every signal its text, evidence and rule version", () => {
    const [s] = runOne(qs(6).map((q) => ({ q, pick: 0 }))).signals;
    expect(s).toMatchObject({ ruleVersionId: "rv", confidence: "medium" });
    expect(s.evidenceAnswerIds).toHaveLength(6);
    for (const text of [s.finding, s.evidence, s.action, s.howToCheck]) expect(text.length).toBeGreaterThan(10);
    expect(s.priority).toBeGreaterThan(0);
  });
});

describe("caps and repeat rule", () => {
  it("keeps at most 3 signals per student", () => {
    const answers = [1, 2, 3, 4].flatMap((t) =>
      qs(6, { topicId: `top${t}`, subtopicId: `sub${t}` }, `t${t}_`).map((q) => ({ q, pick: 0 })),
    );
    expect(runOne(answers).signals).toHaveLength(3);
  });

  const card = (i: number, over: Partial<{ studentId: string; live: boolean; kind: "D4" | "D1_VERIFY" }> = {}) => ({
    studentId: `s${i}`,
    priority: i,
    live: false,
    kind: "D4" as "D4" | "D1_VERIFY",
    ...over,
  });

  it("caps the queue at 10 a day, minus what was decided", () => {
    const open = Array.from({ length: 14 }, (_, i) => card(i));
    expect(selectQueue(open, 0, DEFAULT_RULES)).toHaveLength(10);
    expect(selectQueue(open, 4, DEFAULT_RULES)).toHaveLength(6);
    expect(selectQueue(open, 12, DEFAULT_RULES)).toEqual([]);
  });

  it("orders live first, then perlu dicek, then priority, max 3 per student", () => {
    const open = [card(9), card(0, { kind: "D1_VERIFY" }), card(1, { live: true })];
    expect(selectQueue(open, 0, DEFAULT_RULES).map((c) => c.studentId)).toEqual(["s1", "s0", "s9"]);
    const same = [1, 2, 3, 4].map((i) => card(i, { studentId: "one" }));
    expect(selectQueue(same, 0, DEFAULT_RULES)).toHaveLength(3);
  });

  it("reopens a decided suggestion after 7 days of new evidence, or when worse", () => {
    const f = { createdAt: "2026-01-01T00:00:00.000Z", sptSnapshot: 60 };
    const at = (newestEvidenceAt: string, spt = 60) => signalStatus({ newestEvidenceAt, spt }, f, DEFAULT_RULES);
    expect(signalStatus({ newestEvidenceAt: "2026-01-01T00:00:00.000Z", spt: 1 }, null, DEFAULT_RULES)).toBe("open");
    expect(at("2025-12-30T00:00:00.000Z", 10)).toBe("decided");
    expect(at("2026-01-07T23:59:59.000Z")).toBe("decided");
    expect(at("2026-01-08T00:00:00.000Z")).toBe("open");
    expect(at("2026-01-02T00:00:00.000Z", 59)).toBe("open");
    expect(at("2026-01-02T00:00:00.000Z", 61)).toBe("decided");
  });
});

describe("D5", () => {
  const stat = (over: Partial<ItemStat> = {}): ItemStat => ({
    questionId: "q",
    questionVersion: 1,
    ruleVersionId: "rv",
    n: 30,
    pCorrect: 0.6,
    discrimination: 0.3,
    distractorShare: { a: 0.5, b: 0.3, c: 0.2 },
    medianSec: 40,
    sLog: 0.2,
    changeShare: 0.1,
    d5Findings: [],
    ...over,
  });
  const found = (over: Partial<ItemStat>, wrong = 12, difficulty: 1 | 2 | 3 = 2) =>
    d5Checks(stat(over), question("q", { difficulty }), wrong, 40, config())
      .filter((c) => c.met)
      .map((c) => c.code);

  it("trap: one distractor holds 60% of wrong answers", () => {
    expect(found({ distractorShare: { a: 0.6, b: 0.3, c: 0.1 } })).toEqual(["trap"]);
    expect(found({ distractorShare: { a: 0.59, b: 0.31, c: 0.1 } })).toEqual([]);
  });

  it("confusing: 30% change, or evenly spread wrong answers from 10", () => {
    expect(found({ changeShare: 0.3 })).toEqual(["confusing"]);
    expect(found({ changeShare: 0.29 })).toEqual([]);
    const even = { distractorShare: { a: 0.4, b: 0.3, c: 0.3 } };
    expect(found(even, 10)).toEqual(["confusing"]);
    expect(found(even, 9)).toEqual([]);
  });

  it("negative discrimination: below zero", () => {
    expect(found({ discrimination: -0.01 })).toEqual(["negative_discrimination"]);
    expect(found({ discrimination: 0 })).toEqual([]);
  });

  it("label off: two levels apart", () => {
    expect(found({ pCorrect: 0.8 }, 12, 3)).toEqual(["label_off"]);
    expect(found({ pCorrect: 0.75 }, 12, 3)).toEqual([]);
    expect(found({ pCorrect: 0.39 }, 12, 1)).toEqual(["label_off"]);
  });

  it("time consuming: more than 2x similar questions", () => {
    expect(found({ medianSec: 80.1 })).toEqual(["time_consuming"]);
    expect(found({ medianSec: 80 })).toEqual([]);
  });

  it("runs from 30 answers", () => {
    const q = question("q");
    const sessions = (n: number) =>
      Array.from({ length: n }, (_, i) => sessionEvents(`s${i}`, 1, [{ q, pick: 0 }], `u${i}`));
    expect(run(sessions(29), [q]).itemStats[0].d5Findings).toEqual([]);
    expect(run(sessions(30), [q]).itemStats[0].d5Findings.find((c) => c.code === "trap")?.met).toBe(true);
  });
});
