import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@/shared/config";
import { recomputeAll, selectQueue, type StoredEvent } from "@/shared/engine";
import { toEngineQuestions } from "@/shared/pipeline/questions";
import { FIXTURE_IDS, generate, RULE_V1 } from "@/shared/seed";

const data = generate(42);
const result = recomputeAll({
  events: data.events as unknown as StoredEvent[],
  questions: toEngineQuestions(data.master),
  config: { ruleVersionId: RULE_V1, rules: DEFAULT_RULES },
  fixtureStudentIds: [...FIXTURE_IDS],
});
const signalsOf = (name: string) => result.signals.filter((s) => s.studentId === `stu_${name}`);
const only = (name: string) => {
  const list = signalsOf(name);
  expect(list.map((s) => s.kind)).toHaveLength(1);
  return list[0];
};

describe("seed data", () => {
  it("is identical on every run", () => {
    expect(generate(42)).toEqual(data);
    expect(generate(43).events).not.toEqual(data.events);
  });

  it("has 24 students, 150 sessions, about 70 questions and 3 exams", () => {
    const students = data.master.users.filter((u) => u.role === "student" && u.kind === "seed");
    const sessions = data.master.sessions.filter((s) => s.examId !== "ex_fixture");
    expect(students).toHaveLength(24);
    expect(sessions).toHaveLength(150);
    for (const student of students) {
      const third = ["raka", "dinda", "bima", "sari", "tio", "nadia"].some((p) => student.id === `stu_${p}`);
      expect(sessions.filter((s) => s.studentId === student.id)).toHaveLength(third ? 7 : 6);
    }
    for (const exam of data.master.exams.filter((e) => e.status === "aktif")) {
      expect(sessions.filter((s) => s.examId === exam.id)).toHaveLength(50);
      expect(data.master.examQuestions.filter((q) => q.examId === exam.id)).toHaveLength(10);
    }
    expect(data.master.questions.filter((q) => !q.isFixture).length).toBeGreaterThanOrEqual(65);
    expect(data.master.options.filter((o) => !o.isCorrect && !o.misconceptionId)).toEqual([]);
  });

  it("never repeats an option text within a question", () => {
    for (const q of data.master.questions) {
      const texts = data.master.options.filter((o) => o.questionId === q.id).map((o) => o.text);
      expect(new Set(texts).size, q.id).toBe(texts.length);
    }
  });
});

describe("personas", () => {
  it("Raka: D4 frac_add_across, 7 of 12, tinggi over 3 sessions", () => {
    const s = only("raka");
    expect(s).toMatchObject({ kind: "D4", topicId: "t_frac", confidence: "high" });
    expect(s.evidence).toContain("7 dari 12 jawaban salah");
    expect(s.finding).toContain("frac_add_across");
    expect(s.explain.sessions).toBe(3);
  });

  it("Dinda: D1, tinggi", () => {
    expect(only("dinda")).toMatchObject({ kind: "D1", topicId: "t_neg", confidence: "high" });
  });

  it("Bima: D3, tinggi, time ratio about 1.8", () => {
    expect(only("bima")).toMatchObject({ kind: "D3", topicId: "t_frac", confidence: "high" });
    const ratio = result.topicScores.find((x) => x.studentId === "stu_bima" && x.topicId === "t_frac")!.timeRatio!;
    expect(ratio).toBeGreaterThan(1.65);
    expect(ratio).toBeLessThan(1.95);
  });

  it("Sari: D2 harmful", () => {
    expect(only("sari")).toMatchObject({ kind: "D2", topicId: "t_lin" });
  });

  it("Tio: changes often, no signal", () => {
    expect(signalsOf("tio")).toEqual([]);
    const tio = result.answers.filter((a) => a.studentId === "stu_tio" && a.topicId === "t_lin");
    expect(tio.filter((a) => a.changes >= 2).length / tio.length).toBeGreaterThanOrEqual(0.3);
  });

  it("Nadia: perlu dicek mentor, tinggi", () => {
    expect(only("nadia")).toMatchObject({ kind: "D1_VERIFY", topicId: "t_neg", confidence: "high" });
  });

  it("Fajar: 3 linear answers, belum cukup data", () => {
    const score = result.topicScores.find((x) => x.studentId === "stu_fajar" && x.topicId === "t_lin")!;
    expect(score).toMatchObject({ answers: 3, segment: "insufficient", confidence: "low" });
    expect(signalsOf("fajar")).toEqual([]);
  });

  it("raises every detection and both planted D5 questions", () => {
    expect(new Set(result.signals.map((s) => s.kind))).toEqual(new Set(["D1", "D1_VERIFY", "D2", "D3", "D4", "WEAK"]));
    const met = (id: string) =>
      result.itemStats
        .find((s) => s.questionId === id)!
        .d5Findings.filter((f) => f.met)
        .map((f) => f.code);
    expect(met("q_neg_1_9")).toContain("negative_discrimination");
    expect(met("q_lin_2_5")).toContain("time_consuming");
  });

  it("keeps every persona card inside the daily queue after past decisions", () => {
    const decided = new Set(data.feedback.map((f) => f.matchKey));
    const queue = selectQueue(
      result.signals.filter((s) => !decided.has(s.matchKey)),
      0,
      DEFAULT_RULES,
    );
    for (const name of ["raka", "dinda", "bima", "sari", "nadia"]) {
      expect(queue.map((s) => s.studentId)).toContain(`stu_${name}`);
    }
  });

  it("gives fixtures features only, outside item statistics", () => {
    expect(result.answers.filter((a) => a.studentId.startsWith("fix_"))).toHaveLength(2);
    expect(result.topicScores.filter((s) => s.studentId.startsWith("fix_"))).toEqual([]);
    expect(result.itemStats.find((s) => s.questionId.startsWith("q_fix"))).toBeUndefined();
  });
});
