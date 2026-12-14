import type { RuleConfig } from "@/shared/config";
import type { SignalKind } from "@/shared/domain";
import { detect, type Detection } from "./detections";
import { finalizeStudent, indexQuestions, isCandidate, questionKey, rawFeatures } from "./features";
import { computeItemStats } from "./items";
import { cmp, groupBy, gt, gte, lt, mean, num } from "./math";
import { priorityOf, score, sessionOrder, weighItems, type Item, type ItemInput, type Score } from "./scores";
import { cardText } from "./templates";
import type {
  AnswerFeature,
  EngineConfig,
  EngineQuestion,
  Flag,
  ItemStat,
  ScorePoint,
  Signal,
  StoredEvent,
  TopicScore,
} from "./types";

export * from "./types";
export { d2Stats } from "./detections";
export { computeItemStats, d5Checks, observedLevel } from "./items";
export { extractTrail, type AnswerRecord } from "./trail";

type StudentResult = { topicScores: TopicScore[]; flags: Flag[]; signals: Signal[] };
type Found = Omit<Detection, "kind"> & { kind: SignalKind };

const mainSubtopic = (items: Item[]) =>
  [...groupBy(items, (i) => i.a.subtopicId)].sort((x, y) => y[1].length - x[1].length || cmp(x[0], y[0]))[0][0];

/** Scores, flags and signals of one student from their finalized answers. */
function evaluateStudent(
  answers: AnswerFeature[],
  lookup: ReturnType<typeof indexQuestions>,
  config: EngineConfig,
): StudentResult {
  const out: StudentResult = { topicScores: [], flags: [], signals: [] };
  if (!answers.length) return out;
  const { rules, ruleVersionId } = config;
  const studentId = answers[0].studentId;
  const order = sessionOrder(answers);
  const computedAt = answers
    .map((a) => a.answeredAt)
    .sort()
    .at(-1)!;

  for (const [topicId, topicAnswers] of [...groupBy(answers, (a) => a.topicId)].sort(([a], [b]) => cmp(a, b))) {
    const base: ItemInput[] = topicAnswers.map((a) => {
      const q = lookup(a.questionId, a.questionVersion);
      return { a, q, candidate: isCandidate(a, q, config), unreliable: false };
    });
    const fast = base.filter((x) => x.candidate);
    if (fast.length) {
      const acc = mean(fast.map((x) => (x.a.isCorrect ? 1 : 0)));
      const limit = mean(fast.map((x) => 1 / x.q.options.length)) + rules.d1.chanceMargin;
      if (!gt(acc, limit)) for (const x of fast) x.unreliable = true;
    }

    const topicSessions = order.filter((id) => topicAnswers.some((a) => a.sessionId === id));
    const items = weighItems(base, topicSessions, config);
    const topic = score(items, order, config);

    // Score as it stood after each session.
    const history = (subset: ItemInput[]): ScorePoint[] => {
      const own = topicSessions.filter((id) => subset.some((x) => x.a.sessionId === id));
      return own.map((sessionId, index) => {
        const seen = new Set(own.slice(0, index + 1));
        const s = score(
          weighItems(
            subset.filter((x) => seen.has(x.a.sessionId)),
            topicSessions.slice(0, topicSessions.indexOf(sessionId) + 1),
            config,
          ),
          order,
          config,
        );
        const at = subset
          .filter((x) => x.a.sessionId === sessionId)
          .map((x) => x.a.answeredAt)
          .sort()
          .at(-1)!;
        return { sessionId, at, spt: s.spt, confidence: s.confidence };
      });
    };
    const toRow = (id: string, s: Score, points: ScorePoint[]): TopicScore => ({
      studentId,
      topicId: id,
      ruleVersionId,
      ...s,
      history: points,
      computedAt,
    });
    out.topicScores.push(toRow(topicId, topic, history(base)));
    for (const [subtopicId, list] of [...groupBy(items, (i) => i.a.subtopicId)].sort(([a], [b]) => cmp(a, b))) {
      out.topicScores.push(
        toRow(subtopicId, score(list, order, config), history(base.filter((x) => x.a.subtopicId === subtopicId))),
      );
    }

    const found: Found[] = detect(items, config);
    for (const d of found) {
      const matchKey = `${studentId}:${topicId}:${d.kind}`;
      out.flags.push({
        id: `flg_${ruleVersionId}_${matchKey}`,
        matchKey,
        studentId,
        topicId,
        subtopicId: mainSubtopic(d.evidence),
        kind: d.kind as Flag["kind"],
        evidence: {
          answerIds: d.evidence.map((i) => i.a.answerId),
          checks: d.checks,
          ...(d.code ? { code: d.code, label: d.label } : {}),
        },
        ruleVersionId,
      });
    }

    // A "Paham tapi lambat" segment without a D3 flag still gives the D3 card.
    if (topic.segment === "slow" && !found.some((d) => d.kind === "D3")) {
      found.push({
        kind: "D3",
        evidence: items,
        checks: [
          {
            label: "Segmen Paham tapi lambat",
            value: `SPT ${Math.round(topic.spt)}, rasio ${num(topic.timeRatio)}`,
            threshold: `SPT >= ${rules.segments.mastered}, rasio > ${num(rules.segments.slowRatio)}`,
            met: true,
          },
        ],
        facts: { acc: topic.a, ratio: topic.timeRatio },
      });
    }
    if (topic.segment === "weak" && !found.length) {
      const settled = items.filter((i) => i.q.status !== "kalibrasi");
      if (settled.length >= rules.minAnswersPerTopic) {
        const s = score(settled, order, config);
        if (lt(s.spt, rules.segments.growing)) {
          const wrong = settled.filter((i) => !i.a.isCorrect);
          found.push({
            kind: "WEAK",
            evidence: wrong.length ? wrong : settled,
            checks: [
              {
                label: "SPT topik",
                value: String(Math.round(s.spt)),
                threshold: `< ${rules.segments.growing}`,
                met: true,
              },
            ],
            facts: {},
          });
        }
      }
    }

    const topicName = base[0].q.topicName;
    const priority = priorityOf(base[0].q.topicWeight, topic.spt, topic.confidence, config);
    for (const d of found) {
      const matchKey = `${studentId}:${topicId}:${d.kind}`;
      const facts = { ...d.facts, sessions: topic.sessions, answers: topic.answers, spt: topic.spt };
      out.signals.push({
        id: `sig_${ruleVersionId}_${matchKey}`,
        matchKey,
        studentId,
        topicId,
        subtopicId: mainSubtopic(d.evidence),
        kind: d.kind,
        ...cardText(d.kind, topicName, facts, d.code ? { code: d.code, label: d.label! } : undefined),
        confidence: topic.confidence,
        priority: priority.value,
        spt: topic.spt,
        evidenceAnswerIds: d.evidence.map((i) => i.a.answerId),
        explain: {
          checks: d.checks,
          spt: {
            a: topic.a,
            k: topic.k,
            s: topic.s,
            p: topic.p,
            b: topic.b,
            weights: [rules.spt.wA, rules.spt.wK, rules.spt.wS, rules.spt.wP, rules.spt.wB],
            value: topic.spt,
            answers: topic.answers,
          },
          nEff: topic.nEff,
          sessions: topic.sessions,
          priority,
        },
        live: false,
        newestEvidenceAt: d.evidence
          .map((i) => i.a.answeredAt)
          .sort()
          .at(-1)!,
        status: "open",
        ruleVersionId,
        createdAt: computedAt,
        updatedAt: computedAt,
      });
    }
  }

  out.signals = out.signals
    .sort(
      (a, b) =>
        Number(b.kind === "D1_VERIFY") - Number(a.kind === "D1_VERIFY") ||
        b.priority - a.priority ||
        cmp(a.matchKey, b.matchKey),
    )
    .slice(0, rules.limits.perStudent);
  return out;
}

const statsMap = (stats: ItemStat[]) => new Map(stats.map((s) => [questionKey(s.questionId, s.questionVersion), s]));

/**
 * Processes one ended session. Returns every answer of the student (the new session moves their own
 * median ratio), plus their scores, flags and signals.
 */
export function processSession(input: {
  events: StoredEvent[];
  questions: EngineQuestion[];
  history: AnswerFeature[];
  itemStats: ItemStat[];
  config: EngineConfig;
}): { answers: AnswerFeature[] } & StudentResult {
  const { config } = input;
  const lookup = indexQuestions(input.questions);
  const fresh = rawFeatures(input.events, lookup, config.ruleVersionId);
  const freshSessions = new Set(input.events.map((e) => e.sessionId));
  const history = input.history.filter((a) => !freshSessions.has(a.sessionId));
  const answers = finalizeStudent([...history, ...fresh], lookup, statsMap(input.itemStats), config);
  return { answers, ...evaluateStudent(answers, lookup, config) };
}

export function recomputeAll(input: {
  events: StoredEvent[];
  questions: EngineQuestion[];
  config: EngineConfig;
  fixtureStudentIds: string[];
}): { answers: AnswerFeature[]; itemStats: ItemStat[] } & StudentResult {
  const { config } = input;
  const lookup = indexQuestions(input.questions);
  const fixtures = new Set(input.fixtureStudentIds);
  const raw = rawFeatures(input.events, lookup, config.ruleVersionId);
  const real = (list: AnswerFeature[]) => list.filter((a) => !fixtures.has(a.studentId));
  const map = statsMap(computeItemStats(real(raw), input.questions, config));
  const answers: AnswerFeature[] = [];
  const topicScores: TopicScore[] = [];
  const flags: Flag[] = [];
  const signals: Signal[] = [];
  for (const [studentId, list] of [...groupBy(raw, (a) => a.studentId)].sort(([a], [b]) => cmp(a, b))) {
    const own = finalizeStudent(list, lookup, map, config);
    answers.push(...own);
    if (fixtures.has(studentId)) continue;
    const r = evaluateStudent(own, lookup, config);
    topicScores.push(...r.topicScores);
    flags.push(...r.flags);
    signals.push(...r.signals);
  }
  // Item statistics use the cut times, so they match what is stored.
  const itemStats = computeItemStats(real(answers), input.questions, config);
  return { answers, itemStats, topicScores, flags, signals };
}

/** 7-day repeat rule: a decided suggestion reopens on newer evidence after the window, or when worse. */
export function signalStatus(
  s: { newestEvidenceAt: string; spt: number | null },
  f: { createdAt: string; sptSnapshot: number | null } | null,
  rules: RuleConfig,
): "open" | "decided" {
  if (!f) return "open";
  const age = Date.parse(s.newestEvidenceAt) - Date.parse(f.createdAt);
  if (age <= 0) return "decided";
  const worse = s.spt !== null && f.sptSnapshot !== null && s.spt < f.sptSnapshot - 1e-4;
  return gte(age, rules.limits.repeatDays * 86_400_000) || worse ? "open" : "decided";
}

/** Live cards first, then "perlu dicek", then priority; capped per student and per mentor per day. */
export function selectQueue<T extends { studentId: string; priority: number; live: boolean; kind: SignalKind }>(
  open: T[],
  decidedToday: number,
  rules: RuleConfig,
): T[] {
  const perStudent = new Map<string, number>();
  return [...open]
    .sort(
      (a, b) =>
        Number(b.live) - Number(a.live) ||
        Number(b.kind === "D1_VERIFY") - Number(a.kind === "D1_VERIFY") ||
        b.priority - a.priority ||
        cmp(a.studentId, b.studentId) ||
        cmp(a.kind, b.kind),
    )
    .filter((s) => {
      const n = (perStudent.get(s.studentId) ?? 0) + 1;
      perStudent.set(s.studentId, n);
      return n <= rules.limits.perStudent;
    })
    .slice(0, Math.max(0, rules.limits.perMentorPerDay - decidedToday));
}
