import type { Confidence, Segment } from "@/shared/domain";
import { clamp, groupBy, cmp, gt, gte, lt, mean, median, sd, sum } from "./math";
import type { AnswerFeature, EngineConfig, EngineQuestion } from "./types";

export type ItemInput = { a: AnswerFeature; q: EngineQuestion; candidate: boolean; unreliable: boolean };
export type Item = ItemInput & { weight: number };

/** Sessions in time order: the first answer time, then id. */
export function sessionOrder(answers: AnswerFeature[]): string[] {
  return [...groupBy(answers, (a) => a.sessionId)]
    .map(([id, list]) => ({ id, at: list.map((a) => a.answeredAt).sort()[0] }))
    .sort((x, y) => cmp(x.at, y.at) || cmp(x.id, y.id))
    .map((x) => x.id);
}

/** b_i = difficulty x recency x reliability, for the answers of one student in one topic or subtopic. */
export function weighItems(
  answers: ItemInput[],
  /** Sessions containing the topic, oldest first. */
  topicSessions: string[],
  config: EngineConfig,
): Item[] {
  const { rules } = config;
  return answers.map((x) => {
    const later = topicSessions.length - 1 - topicSessions.indexOf(x.a.sessionId);
    const recency = 0.5 ** (later / rules.recencyHalfLifeSessions);
    const reliability = x.unreliable ? rules.reliabilityFast : 1;
    return { ...x, weight: rules.difficultyWeights[x.q.difficulty - 1] * recency * reliability };
  });
}

export function weightedAccuracy(items: Item[]): number {
  const total = sum(items.map((i) => i.weight));
  return total > 0 ? sum(items.map((i) => (i.a.isCorrect ? i.weight : 0))) / total : 0;
}

export function fluency(ratio: number, config: EngineConfig): number {
  const { fullRatio, zeroRatio } = config.rules.fluency;
  return clamp(1 - (ratio - fullRatio) / (zeroRatio - fullRatio));
}

export function stability(items: Item[]): number {
  const perSession = [...groupBy(items, (i) => i.a.sessionId).values()].map((list) =>
    mean(list.map((i) => (i.a.isCorrect ? 1 : 0))),
  );
  return clamp(1 - sd(perSession));
}

/** Share correct on questions retried in a later session after a wrong attempt; `fallback` if none. */
export function recovery(items: Item[], order: string[], fallback: number): number {
  const results: number[] = [];
  for (const list of groupBy(items, (i) => i.a.questionId).values()) {
    const byTime = [...list].sort((x, y) => order.indexOf(x.a.sessionId) - order.indexOf(y.a.sessionId));
    let wrong = false;
    for (const i of byTime) {
      if (wrong) results.push(i.a.isCorrect ? 1 : 0);
      if (!i.a.isCorrect) wrong = true;
    }
  }
  return results.length ? mean(results) : fallback;
}

export const independence = (items: Item[]) => 1 - mean(items.map((i) => (i.a.helpUsed ? 1 : 0)));

export function nEff(items: Item[]): number {
  const total = sum(items.map((i) => i.weight));
  const squares = sum(items.map((i) => i.weight ** 2));
  return squares > 0 ? total ** 2 / squares : 0;
}

export function confidenceOf(answers: number, n: number, sessions: number, config: EngineConfig): Confidence {
  const c = config.rules.confidence;
  if (answers < c.low || lt(n, c.low)) return "low";
  return gte(n, c.high) && sessions >= c.highMinSessions ? "high" : "medium";
}

export function segmentOf(spt: number, ratio: number, confidence: Confidence, config: EngineConfig): Segment {
  const s = config.rules.segments;
  if (confidence === "low") return "insufficient";
  if (gte(spt, s.mastered)) return gt(ratio, s.slowRatio) ? "slow" : "mastered";
  return gte(spt, s.growing) ? "growing" : "weak";
}

export type Score = {
  spt: number;
  a: number;
  k: number;
  s: number;
  p: number;
  b: number;
  nEff: number;
  answers: number;
  sessions: number;
  timeRatio: number;
  confidence: Confidence;
  segment: Segment;
};

export function score(items: Item[], order: string[], config: EngineConfig): Score {
  const w = config.rules.spt;
  const a = weightedAccuracy(items);
  const timeRatio = median(items.map((i) => i.a.ratioAdj));
  const k = fluency(timeRatio, config);
  const s = stability(items);
  const p = recovery(items, order, a);
  const b = independence(items);
  const spt = 100 * (w.wA * a + w.wK * k + w.wS * s + w.wP * p + w.wB * b);
  const n = nEff(items);
  const sessions = new Set(items.map((i) => i.a.sessionId)).size;
  const confidence = confidenceOf(items.length, n, sessions, config);
  return {
    spt,
    a,
    k,
    s,
    p,
    b,
    nEff: n,
    answers: items.length,
    sessions,
    timeRatio,
    confidence,
    segment: segmentOf(spt, timeRatio, confidence, config),
  };
}

export function priorityOf(weight: number, spt: number, confidence: Confidence, config: EngineConfig) {
  const { target, fConfidence, fUrgency } = config.rules.priority;
  const gap = Math.max(0, target - spt);
  const f = fConfidence[confidence === "low" ? 0 : confidence === "medium" ? 1 : 2];
  return { weight, gap, fConfidence: f, fUrgency, value: weight * gap * f * fUrgency };
}
