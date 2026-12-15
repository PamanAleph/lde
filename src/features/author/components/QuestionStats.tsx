import { Check, X } from "lucide-react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Progress } from "@/components/arc/progress/progress";
import { fmtNum } from "@/shared/ui/format";
import { Panel } from "@/shared/ui/Panel";
import type { QuestionDetail } from "../types";
import { D5_LABEL } from "./labels";

export function QuestionStats({ detail }: { detail: QuestionDetail }) {
  const { stats, row } = detail;
  return (
    <Panel aria-label="Statistik soal">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px]">Statistik soal · versi {row.version}</h2>
        <span className="font-mono text-[13px] text-text-secondary">n = {row.n}</span>
      </div>
      <p className="mt-1 text-[13px] text-text-secondary">
        {detail.wordCount} kata · batas baca minimum {fmtNum(detail.readingSec)} detik
      </p>
      {stats === null ? (
        <EmptyState title="Belum ada statistik" description="Statistik muncul setelah 30 jawaban." />
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {[
              ["Proporsi benar", fmtNum(stats.pCorrect, 2)],
              ["Daya pembeda", stats.discrimination === null ? "-" : fmtNum(stats.discrimination, 2)],
              ["Median waktu", `${fmtNum(stats.medianSec, 0)} dtk`],
            ].map(([term, value]) => (
              <div key={term} className="rounded-2xl bg-surface-muted p-3">
                <dt className="text-[13px] text-text-secondary">{term}</dt>
                <dd className="font-mono text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[13px] text-text-secondary">
            Median {fmtNum(stats.expectedRatio)}× perkiraan penulis ({detail.input.expectedSec} dtk).
          </p>
          <h3 className="mt-6 mb-2 text-[15px]">Ke mana jawaban salah pergi? {stats.wrongCount} jawaban salah</h3>
          <div className="flex flex-col gap-3">
            {stats.distractors.map((d) => (
              <Progress key={`${d.text}-${d.code}`} label={`${d.text} · ${d.code}`} value={Math.round(d.share * 100)} showValue />
            ))}
          </div>
          <h3 className="mt-6 mb-1 text-[15px]">Lima pemeriksaan D5</h3>
          <ul className="text-sm">
            {stats.checks.map((c) => (
              <li key={c.code} className="flex items-center gap-2 border-t border-border py-2">
                {c.pass ? (
                  <Check size={16} className="text-success" aria-label="lolos" />
                ) : (
                  <X size={16} className="text-danger" aria-label="bermasalah" />
                )}
                <span className="flex-1">{D5_LABEL[c.code]}</span>
                <span className="text-right font-mono text-[13px] text-text-secondary">{c.value}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
