import { groupBy, gt, lt, median } from "./math";
import { extractTrail } from "./trail";
import type { AnswerFeature, EngineConfig, EngineQuestion, ItemStat, StoredEvent } from "./types";

export const questionKey = (id: string, version: number) => `${id}@${version}`;

export function indexQuestions(questions: EngineQuestion[]) {
  const map = new Map(questions.map((q) => [questionKey(q.id, q.version), q]));
  return (id: string, version: number) => {
    const q = map.get(questionKey(id, version));
    if (!q) throw new Error(`Unknown question ${id} v${version}`);
    return q;
  };
}

type Lookup = ReturnType<typeof indexQuestions>;

/** Features before item medians and the student's own median are applied. */
export function rawFeatures(events: StoredEvent[], lookup: Lookup, ruleVersionId: string): AnswerFeature[] {
  const out: AnswerFeature[] = [];
  for (const [sessionId, list] of groupBy(events, (e) => e.sessionId)) {
    const studentId = list[0].studentId;
    for (const r of extractTrail(list)) {
      const q = lookup(r.questionId, r.questionVersion);
      const first = r.selections[0]?.optionId ?? r.optionId;
      out.push({
        answerId: `${sessionId}:${r.questionId}`,
        ruleVersionId,
        studentId,
        sessionId,
        questionId: r.questionId,
        questionVersion: r.questionVersion,
        subtopicId: q.subtopicId,
        topicId: q.topicId,
        position: r.position,
        optionId: r.optionId,
        displayIndex: r.displayIndex,
        isCorrect: r.isCorrect,
        activeSec: r.activeSec,
        zTime: null,
        ratioRaw: 0,
        ratioAdj: 0,
        changes: r.changes,
        firstCorrect: q.options.find((o) => o.id === first)?.isCorrect ?? false,
        wrongMisconceptionId: r.isCorrect
          ? null
          : (q.options.find((o) => o.id === r.optionId)?.misconception?.id ?? null),
        helpUsed: r.helpAtSec.length > 0,
        disrupted: false,
        answeredAt: r.answeredAt,
      });
    }
  }
  return out;
}

/** Applies m, the disrupted cut, zTime and the student's own median ratio. `answers` = one student. */
export function finalizeStudent(
  answers: AnswerFeature[],
  lookup: Lookup,
  stats: Map<string, ItemStat>,
  config: EngineConfig,
): AnswerFeature[] {
  const { rules } = config;
  const out = answers.map((a) => {
    const q = lookup(a.questionId, a.questionVersion);
    const stat = stats.get(questionKey(a.questionId, a.questionVersion));
    const enough = !!stat && stat.n >= rules.d5.minAnswers && stat.medianSec > 0;
    const m = enough ? stat.medianSec : q.expectedSec;
    const limit = rules.disruptedFactor * m;
    const disrupted = a.disrupted || gt(a.activeSec, limit);
    const activeSec = Math.min(a.activeSec, limit);
    return {
      ...a,
      activeSec,
      disrupted,
      ratioRaw: activeSec / m,
      zTime: enough && stat.sLog > 0 && activeSec > 0 ? (Math.log(activeSec) - Math.log(m)) / stat.sLog : null,
    };
  });
  const own = median(
    out.filter((a) => lookup(a.questionId, a.questionVersion).difficulty >= 2).map((a) => a.ratioRaw),
  );
  for (const a of out) a.ratioAdj = own > 0 ? a.ratioRaw / own : a.ratioRaw;
  return out;
}

/** "Very fast": medium or hard, under the reading floor or the ratio limit. Never on kalibrasi. */
export function isCandidate(a: AnswerFeature, q: EngineQuestion, config: EngineConfig): boolean {
  const { rules } = config;
  if (q.difficulty < 2 || q.status === "kalibrasi") return false;
  return lt(a.activeSec, q.wordCount / rules.readingWps) || lt(a.ratioAdj, rules.d1.ratioMax);
}
