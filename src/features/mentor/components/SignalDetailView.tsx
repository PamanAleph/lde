import Link from "next/link";
import { CONFIDENCE_LABEL, SEGMENT_LABEL } from "@/shared/domain";
import { fmtDay, fmtNum } from "@/shared/ui/format";
import { Panel } from "@/shared/ui/Panel";
import type { SignalDetail } from "../types";
import { DecisionForm } from "./DecisionForm";
import { EvidenceTable } from "./EvidenceTable";
import { KindChip } from "./labels";

const SPT_LABELS = [
  ["a", "A, akurasi tertimbang"],
  ["k", "K, kelancaran"],
  ["s", "S, stabilitas"],
  ["p", "P, pemulihan"],
  ["b", "B, kemandirian"],
] as const;

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-border py-4">
      <h3 className="text-sm">{title}</h3>
      <div className="mt-2 rounded-2xl bg-surface-muted p-3 font-mono text-[13px] leading-relaxed break-words">{children}</div>
    </div>
  );
}

export function SignalDetailView({ detail }: { detail: SignalDetail }) {
  const { card, explain } = detail;
  const { spt, priority } = explain;
  const facts = [
    ["Segmen topik", SEGMENT_LABEL.mentor[detail.segment]],
    ["SPT topik", detail.spt === null ? "belum cukup data" : fmtNum(detail.spt)],
    ["Keyakinan", CONFIDENCE_LABEL[card.confidence]],
    ["Prioritas", fmtNum(card.priority)],
  ];
  const terms = SPT_LABELS.map(([key], i) => `${fmtNum(spt.weights[i] ?? 0, 2)}·${fmtNum(spt[key], 2)}`);

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="min-w-0 flex-[999_1_600px]">
        <div className="flex flex-wrap items-center gap-3">
          <KindChip kind={card.kind} />
          <span className="text-[13px] text-text-secondary">Saran untuk mentor · tidak mengubah nilai apa pun</span>
        </div>
        <h1 className="mt-3 text-4xl">
          {card.studentName}: {card.finding}
        </h1>
        <dl className="mt-5 flex flex-wrap gap-8">
          {facts.map(([term, value]) => (
            <div key={term}>
              <dt className="text-[13px] text-text-secondary">{term}</dt>
              <dd className="mt-0.5 text-lg font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <dl className="mt-5 grid grid-cols-[84px_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <dt className="text-text-secondary">Bukti</dt>
          <dd>{card.evidence}</dd>
          <dt className="text-text-secondary">Tindakan</dt>
          <dd>{card.action}</dd>
          <dt className="text-text-secondary">Cara cek</dt>
          <dd>{card.howToCheck}</dd>
        </dl>

        <h2 className="mt-8 mb-3 text-[17px]">Bukti: {detail.evidence.length} jawaban</h2>
        <EvidenceTable evidence={detail.evidence} />
        <p className="mt-2 text-[13px]">
          <Link className="text-accent underline" href={`/mentor/students/${card.studentId}`}>
            Buka linimasa lengkap
          </Link>
        </p>
        {card.response ? (
          <div className="mt-5 rounded-2xl bg-surface-muted p-4">
            <p className="text-[13px] text-text-secondary">
              Tanggapan {card.studentName}, {fmtDay(card.response.createdAt)}
            </p>
            <p className="mt-0.5">&quot;{card.response.text}&quot;</p>
          </div>
        ) : null}
        <DecisionForm card={card} />
      </div>

      <Panel aria-label="Kenapa sinyal ini muncul" className="min-w-0 flex-[1_1_360px]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xl">Kenapa?</h2>
          <span className="font-mono text-[13px] text-text-secondary">
            aturan {detail.ruleLabel} · {fmtDay(card.updatedAt)}
          </span>
        </div>
        <div className="mt-3">
          <Step title="1 · Aturan yang diperiksa">
            {explain.checks.map((c) => (
              <div key={c.label} className="mb-2 last:mb-0">
                <p>{c.label}</p>
                <p>
                  {c.value} · ambang {c.threshold}{" "}
                  <span className={c.met ? "text-success" : "text-text-secondary"}>
                    {c.met ? "✓ terpenuhi" : "✗ tidak terpenuhi"}
                  </span>
                </p>
              </div>
            ))}
          </Step>
          <Step title="2 · Skor topik (SPT)">
            {SPT_LABELS.map(([key, label]) => (
              <p key={key}>
                {label} = {fmtNum(spt[key], 2)}
              </p>
            ))}
            <p className="mt-2">SPT = 100 × ({terms.join(" + ")})</p>
            <p>
              = <strong>{fmtNum(spt.value)}</strong> dari {spt.answers} jawaban
            </p>
          </Step>
          <Step title="3 · Keyakinan">
            <p>n_eff = (Σ b)² / Σ b² = {fmtNum(explain.nEff)}</p>
            <p>
              {explain.sessions} sesi → <strong>{CONFIDENCE_LABEL[card.confidence]}</strong>
            </p>
          </Step>
          <Step title="4 · Prioritas">
            <p>bobot_topik × jarak dari 80 × f_keyakinan × f_urgensi</p>
            <p>
              {fmtNum(priority.weight, 2)} × {fmtNum(priority.gap)} × {fmtNum(priority.fConfidence, 2)} ×{" "}
              {fmtNum(priority.fUrgency, 2)} = <strong>{fmtNum(priority.value)}</strong>
            </p>
          </Step>
        </div>
        <p className="text-[13px] text-text-secondary">
          b = bobot kesulitan × kekinian × keandalan. Versi aturan <span className="font-mono">{detail.ruleVersionId}</span>.
        </p>
      </Panel>
    </div>
  );
}
