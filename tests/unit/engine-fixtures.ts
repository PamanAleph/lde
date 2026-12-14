/** Hand-built answers, turned into real events so the engine is tested through its public input. */
import { DEFAULT_RULES, type RuleConfig } from "@/shared/config";
import { recomputeAll, type EngineConfig, type EngineQuestion, type StoredEvent } from "@/shared/engine";

export const config = (rules: RuleConfig = DEFAULT_RULES): EngineConfig => ({ ruleVersionId: "rv", rules });

const TAGS = ["tag_a", "tag_b", "tag_c"];

export function question(id: string, over: Partial<EngineQuestion> = {}): EngineQuestion {
  return {
    id,
    version: 1,
    subtopicId: "sub1",
    topicId: "top1",
    topicName: "Topik",
    topicWeight: 1,
    difficulty: 2,
    status: "aktif",
    expectedSec: 40,
    wordCount: 12,
    text: id,
    options: [
      { id: `${id}_ok`, isCorrect: true, misconception: null },
      ...TAGS.map((tag, i) => ({
        id: `${id}_w${i}`,
        isCorrect: false,
        misconception: { id: `mc_${tag}`, code: tag, label: tag },
      })),
    ],
    ...over,
  };
}

export type Answer = {
  q: EngineQuestion;
  /** true = keyed option, number = wrong option index. */
  pick: true | number;
  sec?: number;
  /** Options picked before the final one, in order. */
  before?: (true | number)[];
  help?: boolean;
  away?: number;
  position?: number;
};

let counter = 0;

export function sessionEvents(sessionId: string, day: number, answers: Answer[], studentId = "s1"): StoredEvent[] {
  const out: StoredEvent[] = [];
  let mono = 1000;
  let seq = 0;
  const push = (type: string, payload: Record<string, unknown>) => {
    const at = new Date(Date.UTC(2026, 0, day) + mono).toISOString();
    out.push({
      eventId: `e${++counter}`,
      studentId,
      sessionId,
      seq: ++seq,
      clientTs: at,
      serverTs: at,
      monoMs: mono,
      appVersion: "test",
      type,
      payload,
    } as unknown as StoredEvent);
  };
  const optionId = (q: EngineQuestion, pick: true | number) => (pick === true ? `${q.id}_ok` : `${q.id}_w${pick}`);
  answers.forEach((a, index) => {
    const final = optionId(a.q, a.pick);
    const order = a.q.options.map((o) => o.id).filter((id) => id !== final);
    order.splice(a.position ?? index % a.q.options.length, 0, final);
    const sec = a.sec ?? 40;
    push("question_shown", { questionId: a.q.id, questionVersion: 1, optionOrder: order, position: index + 1 });
    const shown = mono;
    if (a.help) push("help_opened", { questionId: a.q.id, helpType: "petunjuk" });
    [...(a.before ?? []), a.pick].forEach((pick, n) => {
      const id = optionId(a.q, pick);
      push("option_selected", {
        questionId: a.q.id,
        optionId: id,
        displayIndex: order.indexOf(id),
        selectionIndex: n + 1,
      });
    });
    if (a.away) {
      push("focus_lost", { questionId: a.q.id });
      push("focus_regained", { questionId: a.q.id, awayMs: a.away * 1000 });
    }
    mono = shown + (sec + (a.away ?? 0)) * 1000;
    push("answer_submitted", { questionId: a.q.id, optionId: final, isCorrect: a.pick === true });
    mono += 100;
  });
  return out;
}

/** Runs the engine over several sessions of one or more students. */
export function run(sessions: StoredEvent[][], questions: EngineQuestion[], rules: RuleConfig = DEFAULT_RULES) {
  return recomputeAll({ events: sessions.flat(), questions, config: config(rules), fixtureStudentIds: [] });
}

export function runOne(answers: Answer[], rules: RuleConfig = DEFAULT_RULES) {
  const questions = [...new Map(answers.map((a) => [a.q.id, a.q])).values()];
  return run([sessionEvents("ses1", 1, answers)], questions, rules);
}
