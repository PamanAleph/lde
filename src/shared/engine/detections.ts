import type { FlagKind } from "@/shared/domain";
import { cmp, groupBy, gt, gte, lt, lte, mean, median, num, pct } from "./math";
import { weightedAccuracy, type Item } from "./scores";
import type { Check, EngineConfig } from "./types";

export type Detection = {
  kind: FlagKind;
  evidence: Item[];
  checks: Check[];
  /** Numbers for the card templates. */
  facts: Record<string, number>;
  code?: string;
  label?: string;
};

const correctShare = (items: Item[]) => mean(items.map((i) => (i.a.isCorrect ? 1 : 0)));
const hardMedium = (items: Item[]) => items.filter((i) => i.q.difficulty >= 2);
const chanceOf = (items: Item[]) => mean(items.map((i) => 1 / i.q.options.length));

export function detectVerify(items: Item[], config: EngineConfig): Detection | null {
  const { d1 } = config.rules;
  const fast = items.filter((i) => i.candidate);
  const hardCorrect = fast.filter((i) => i.q.difficulty === 3 && i.a.isCorrect);
  if (!hardCorrect.length) return null;
  const acc = correctShare(fast);
  const limit = chanceOf(fast) + d1.farAboveChanceMargin;
  if (!gt(acc, limit)) return null;
  return {
    kind: "D1_VERIFY",
    evidence: hardCorrect,
    checks: [
      { label: "Jawaban sulit yang cepat dan benar", value: String(hardCorrect.length), threshold: ">= 1", met: true },
      { label: "Akurasi jawaban cepat", value: pct(acc), threshold: `> ${pct(limit)}`, met: true },
    ],
    facts: {
      hardCorrect: hardCorrect.length,
      fast: fast.length,
      fastCorrect: fast.filter((i) => i.a.isCorrect).length,
      sec: median(hardCorrect.map((i) => i.a.activeSec)),
    },
  };
}

export function detectGuessing(items: Item[], config: EngineConfig): Detection | null {
  const { d1 } = config.rules;
  const scope = hardMedium(items);
  const fast = scope.filter((i) => i.candidate);
  const most = Math.max(0, ...[...groupBy(fast, (i) => i.a.sessionId).values()].map((l) => l.length));
  if (most < d1.minCandidates) return null;

  const normal = scope.filter((i) => !i.candidate);
  const acc = correctShare(fast);
  const limit = chanceOf(fast) + d1.chanceMargin;
  const lowAccuracy = normal.length > 0 && lte(acc, limit) && lt(acc, correctShare(normal));

  const hard = scope.filter((i) => i.q.difficulty === 3).map((i) => i.a.activeSec);
  const medium = scope.filter((i) => i.q.difficulty === 2).map((i) => i.a.activeSec);
  const flatTime = hard.length > 0 && medium.length > 0 && lte(median(hard), median(medium));

  const byPosition = [...groupBy(fast, (i) => String(i.a.displayIndex))]
    .map(([index, list]) => ({ index: Number(index), count: list.length }))
    .sort((x, y) => y.count - x.count || x.index - y.index)[0];
  const share = byPosition.count / fast.length;
  const positionBias = gte(share, d1.positionShareMin);

  if ([lowAccuracy, flatTime, positionBias].filter(Boolean).length < d1.minEvidence) return null;

  return {
    kind: "D1",
    evidence: fast,
    checks: [
      {
        label: "Jawaban sangat cepat dalam satu sesi",
        value: String(most),
        threshold: `>= ${d1.minCandidates}`,
        met: true,
      },
      {
        label: "Akurasi jawaban cepat setara tebakan acak",
        value: `${pct(acc)} (jawaban biasa ${normal.length ? pct(correctShare(normal)) : "-"})`,
        threshold: `<= ${pct(limit)}`,
        met: lowAccuracy,
      },
      {
        label: "Waktu tidak mengikuti tingkat kesulitan",
        value:
          hard.length && medium.length ? `sulit ${num(median(hard), 1)} d, sedang ${num(median(medium), 1)} d` : "-",
        threshold: "sulit <= sedang",
        met: flatTime,
      },
      {
        label: "Posisi pilihan menumpuk",
        value: `posisi ${byPosition.index + 1}: ${pct(share)}`,
        threshold: `>= ${pct(d1.positionShareMin)}`,
        met: positionBias,
      },
    ],
    facts: { fast: fast.length, fastCorrect: fast.filter((i) => i.a.isCorrect).length },
  };
}

/** Also used for the "productive" note on the mentor queue. */
export function d2Stats(
  answers: { changes: number; firstCorrect: boolean; isCorrect: boolean }[],
  config: EngineConfig,
) {
  const { d2 } = config.rules;
  const changed = answers.filter((a) => a.changes >= d2.minChanges);
  const share = answers.length ? changed.length / answers.length : 0;
  const first = mean(changed.map((a) => (a.firstCorrect ? 1 : 0)));
  const final = mean(changed.map((a) => (a.isCorrect ? 1 : 0)));
  const advantage = final - first;
  const hesitant = changed.length > 0 && gte(share, d2.shareMin);
  const verdict = !hesitant
    ? ("none" as const)
    : lt(advantage, d2.harmful)
      ? ("harmful" as const)
      : gt(advantage, d2.productive)
        ? ("productive" as const)
        : ("neutral" as const);
  return { share, changed: changed.length, total: answers.length, first, final, advantage, verdict };
}

export function detectHesitation(items: Item[], config: EngineConfig): Detection | null {
  const { d2 } = config.rules;
  const stats = d2Stats(
    items.map((i) => i.a),
    config,
  );
  if (stats.verdict !== "harmful") return null;
  const evidence = items.filter((i) => i.a.changes >= d2.minChanges);
  return {
    kind: "D2",
    evidence,
    checks: [
      {
        label: `Jawaban diganti ${d2.minChanges} kali atau lebih`,
        value: pct(stats.share),
        threshold: `>= ${pct(d2.shareMin)}`,
        met: true,
      },
      {
        label: "Akurasi pilihan akhir dikurangi pilihan pertama",
        value: num(stats.advantage),
        threshold: `< ${num(d2.harmful)}`,
        met: true,
      },
    ],
    facts: {
      changed: stats.changed,
      total: stats.total,
      firstCorrect: evidence.filter((i) => i.a.firstCorrect).length,
      finalCorrect: evidence.filter((i) => i.a.isCorrect).length,
    },
  };
}

export function detectSlow(items: Item[], config: EngineConfig): Detection | null {
  const { d3 } = config.rules;
  const scope = hardMedium(items);
  if (!scope.length) return null;
  const acc = weightedAccuracy(scope);
  const ratio = median(scope.map((i) => i.a.ratioAdj));
  if (!gte(acc, d3.accMin) || !gt(ratio, d3.ratioMin)) return null;
  return {
    kind: "D3",
    evidence: scope,
    checks: [
      { label: "Akurasi berbobot soal sedang dan sulit", value: pct(acc), threshold: `>= ${pct(d3.accMin)}`, met: true },
      { label: "Rasio waktu tersesuaikan (median)", value: num(ratio), threshold: `> ${num(d3.ratioMin)}`, met: true },
    ],
    facts: { acc, ratio },
  };
}

export function detectMisconception(items: Item[], config: EngineConfig): Detection | null {
  const { d4 } = config.rules;
  const wrong = items.filter((i) => !i.a.isCorrect && i.q.status !== "kalibrasi");
  const tagged = wrong.flatMap((i) => {
    const tag = i.q.options.find((o) => o.id === i.a.optionId)?.misconception;
    return tag ? [{ item: i, tag }] : [];
  });
  if (!tagged.length) return null;
  const top = [...groupBy(tagged, (t) => t.tag.code).values()].sort(
    (x, y) => y.length - x.length || cmp(x[0].tag.code, y[0].tag.code),
  )[0];
  const count = top.length;
  const share = count / wrong.length;
  const repeated = count >= d4.minRepeats;
  const dominant = gte(share, d4.shareOfWrong) && count >= d4.minShareCount;
  if (!repeated && !dominant) return null;
  const { code, label } = top[0].tag;
  return {
    kind: "D4",
    evidence: top.map((t) => t.item),
    code,
    label,
    checks: [
      { label: `Pola ${code} dipilih`, value: `${count} kali`, threshold: `>= ${d4.minRepeats}`, met: repeated },
      {
        label: "Porsi dari jawaban salah",
        value: `${count} dari ${wrong.length} (${pct(share)})`,
        threshold: `>= ${pct(d4.shareOfWrong)} dan >= ${d4.minShareCount} jawaban`,
        met: dominant,
      },
    ],
    facts: { count, wrong: wrong.length },
  };
}

/** D1 to D4 for one student and topic. */
export function detect(items: Item[], config: EngineConfig): Detection[] {
  if (items.length < config.rules.minAnswersPerTopic) return [];
  const verify = detectVerify(items, config);
  return [
    verify,
    // Fast answers that are mostly right are not guessing.
    verify ? null : detectGuessing(items, config),
    detectHesitation(items, config),
    detectSlow(items, config),
    detectMisconception(items, config),
  ].filter((d): d is Detection => d !== null);
}
