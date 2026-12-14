import type { D5Code } from "@/shared/domain";
import { questionKey } from "./features";
import { cmp, groupBy, gt, gte, lt, lte, mean, median, num, pct, pearson, sd } from "./math";
import type { AnswerFeature, D5Check, EngineConfig, EngineQuestion, ItemStat } from "./types";

/** `answers` must already exclude fixture students and hold whole sessions (rest score). */
export function computeItemStats(
  answers: AnswerFeature[],
  questions: EngineQuestion[],
  config: EngineConfig,
): ItemStat[] {
  const { d5, d2 } = config.rules;
  const byKey = new Map(questions.map((q) => [questionKey(q.id, q.version), q]));
  const sessions = new Map<string, { n: number; correct: number }>();
  for (const a of answers) {
    const s = sessions.get(a.sessionId) ?? { n: 0, correct: 0 };
    s.n++;
    if (a.isCorrect) s.correct++;
    sessions.set(a.sessionId, s);
  }

  const stats: ItemStat[] = [];
  const rows = [...groupBy(answers, (a) => questionKey(a.questionId, a.questionVersion))].sort(([a], [b]) => cmp(a, b));
  for (const [key, list] of rows) {
    const q = byKey.get(key);
    if (!q) continue;
    const wrong = list.filter((a) => !a.isCorrect);
    const pairs = list.flatMap((a) => {
      const s = sessions.get(a.sessionId)!;
      return s.n > 1 ? [{ item: a.isCorrect ? 1 : 0, rest: (s.correct - (a.isCorrect ? 1 : 0)) / (s.n - 1) }] : [];
    });
    stats.push({
      questionId: q.id,
      questionVersion: q.version,
      ruleVersionId: config.ruleVersionId,
      n: list.length,
      pCorrect: mean(list.map((a) => (a.isCorrect ? 1 : 0))),
      discrimination: pearson(
        pairs.map((p) => p.item),
        pairs.map((p) => p.rest),
      ),
      distractorShare: Object.fromEntries(
        q.options
          .filter((o) => !o.isCorrect)
          .map((o) => [o.id, wrong.length ? wrong.filter((a) => a.optionId === o.id).length / wrong.length : 0]),
      ),
      medianSec: median(list.map((a) => a.activeSec)),
      sLog: sd(list.filter((a) => a.activeSec > 0).map((a) => Math.log(a.activeSec))),
      changeShare: mean(list.map((a) => (a.changes >= d2.minChanges ? 1 : 0))),
      d5Findings: [],
    });
  }

  const subtopic = (s: ItemStat) => byKey.get(questionKey(s.questionId, s.questionVersion))!.subtopicId;
  for (const stat of stats) {
    if (stat.n < d5.minAnswers) continue;
    const q = byKey.get(questionKey(stat.questionId, stat.questionVersion))!;
    const peers = stats.filter((s) => s !== stat && s.n >= d5.minAnswers && subtopic(s) === q.subtopicId);
    const peerSec = peers.length ? median(peers.map((s) => s.medianSec)) : q.expectedSec;
    stat.d5Findings = d5Checks(stat, q, Math.round(stat.n * (1 - stat.pCorrect)), peerSec, config);
  }
  return stats;
}

/** Observed difficulty: proportion correct < 0.4 sulit, 0.4 to 0.75 sedang, above mudah. */
export function observedLevel(pCorrect: number): 1 | 2 | 3 {
  return lt(pCorrect, 0.4) ? 3 : lte(pCorrect, 0.75) ? 2 : 1;
}

export function d5Checks(
  stat: ItemStat,
  q: EngineQuestion,
  wrongCount: number,
  peerSec: number,
  config: EngineConfig,
): D5Check[] {
  const { d5 } = config.rules;
  const shares = Object.values(stat.distractorShare);
  const top = Math.max(0, ...shares);
  const spread = shares.length ? top - Math.min(...shares) : 0;
  const level = observedLevel(stat.pCorrect);
  const check = (code: D5Code, met: boolean, value: string, message: string): D5Check => ({
    code,
    met,
    value,
    message,
  });
  const names = ["mudah", "sedang", "sulit"];
  return [
    check(
      "trap",
      wrongCount > 0 && gte(top, d5.trapShare),
      pct(top),
      `Jebakan: satu pilihan salah menampung ${pct(top)} jawaban salah.`,
    ),
    check(
      "confusing",
      gte(stat.changeShare, d5.confusingChangeShare) ||
        (shares.length > 1 && wrongCount >= d5.evenMinWrong && lte(spread, d5.evenSpreadMax)),
      `ganti jawaban ${pct(stat.changeShare)}, selisih sebaran ${pct(spread)}`,
      "Membingungkan: banyak siswa berganti pilihan atau jawaban salah tersebar rata.",
    ),
    check(
      "negative_discrimination",
      stat.discrimination !== null && lt(stat.discrimination, d5.discriminationMin),
      stat.discrimination === null ? "-" : num(stat.discrimination),
      "Daya pembeda negatif: siswa yang kuat justru lebih sering salah. Periksa kunci jawaban.",
    ),
    check(
      "label_off",
      Math.abs(level - q.difficulty) >= d5.labelGap,
      `label ${names[q.difficulty - 1]}, nyata ${names[level - 1]}`,
      "Label meleset: tingkat kesulitan nyata jauh dari label penyusun.",
    ),
    check(
      "time_consuming",
      gt(stat.medianSec, d5.timeFactor * peerSec),
      `${num(stat.medianSec, 0)} d, soal sejenis ${num(peerSec, 0)} d`,
      `Memakan waktu: median lebih dari ${num(d5.timeFactor, 1)} kali soal sejenis.`,
    ),
  ];
}
