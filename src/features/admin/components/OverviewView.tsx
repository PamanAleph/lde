import { MetricCard } from "@/components/arc/metric-card/metric-card";
import { SEGMENT_LABEL, type QuestionStatus, type Segment } from "@/shared/domain";
import { fmtClock, fmtDayTime, fmtNum } from "@/shared/ui/format";
import { LinkButton } from "@/shared/ui/LinkButton";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Panel } from "@/shared/ui/Panel";
import { SEGMENT_BG } from "@/shared/ui/SegmentBadge";
import type { AdminOverview } from "../types";
import { AgreementTable } from "./AgreementTable";

const ORDER: Segment[] = ["weak", "growing", "slow", "mastered", "insufficient"];
const STATUSES: QuestionStatus[] = ["aktif", "kalibrasi", "draf", "ditinjau", "ditandai", "pensiun"];

export function OverviewView({ data }: { data: AdminOverview }) {
  const segments = [...data.segments].sort((a, b) => b.counts.weak - a.counts.weak);
  const { overall, byKind } = data.agreement;
  const { usage, bank } = data;

  return (
    <>
      <PageHeader
        title="Gambaran program"
        description={`${data.students} siswa · ${data.sessions} sesi, termasuk ${data.guestSessions} sesi tamu · versi aturan aktif ${data.ruleLabel} · dihitung ${data.computedAt ? fmtDayTime(data.computedAt) : "belum pernah"}`}
        action={
          <LinkButton variant="secondary" href="/admin/rules">
            Kalibrasi aturan
          </LinkButton>
        }
      />

      <Panel className="mt-7">
        <h2 className="text-lg">Subtopik mana yang paling banyak siswanya belum paham?</h2>
        <p className="text-[13px] text-text-secondary">Porsi siswa per segmen, diurutkan dari Belum paham terbanyak</p>
        <ul className="mt-3.5 flex flex-col gap-2">
          {segments.map((s) => {
            const total = ORDER.reduce((sum, k) => sum + s.counts[k], 0);
            return (
              <li key={s.subtopicId} className="grid grid-cols-[minmax(0,200px)_1fr_64px] items-center gap-3 text-sm">
                <span>{s.name}</span>
                <div
                  role="img"
                  aria-label={ORDER.map((k) => `${SEGMENT_LABEL.mentor[k]} ${s.counts[k]}`).join(", ")}
                  className="flex h-5 overflow-hidden rounded-[4px]"
                >
                  {ORDER.map((k) => (
                    <div key={k} className={SEGMENT_BG[k]} style={{ flex: s.counts[k] }} />
                  ))}
                </div>
                <span className="text-right font-mono">
                  {s.counts.weak} / {total}
                </span>
              </li>
            );
          })}
        </ul>
        <ul className="mt-4 flex flex-wrap gap-4 text-[13px]">
          {ORDER.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className={`size-3.5 rounded-[3px] ${SEGMENT_BG[k]}`} />
              {SEGMENT_LABEL.mentor[k]}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="mt-6 flex flex-wrap items-start gap-6">
        <Panel className="min-w-0 flex-[1_1_520px]">
          <h2 className="text-lg">Seberapa sering mentor setuju dengan label engine?</h2>
          <p className="mt-1 text-[13px] text-text-secondary">
            Dari {overall.total} keputusan mentor. Sampel masih kecil: angka ini titik awal kalibrasi, bukan bukti ketepatan.
          </p>
          <p className="mt-3 font-mono text-3xl">
            {overall.total ? `${fmtNum((overall.agree / overall.total) * 100, 0)}%` : "-"}
            <span className="ml-2 text-sm text-text-secondary">
              setuju · {overall.agree} dari {overall.total}
            </span>
          </p>
          <div className="mt-3 overflow-x-auto">
            <AgreementTable rows={byKind} />
          </div>
        </Panel>
        <Panel className="min-w-0 flex-[1_1_380px]">
          <h2 className="text-lg">Kesehatan bank soal</h2>
          <dl className="mt-3">
            {STATUSES.map((s) => (
              <div key={s} className="flex justify-between border-t border-border py-1.5 text-sm">
                <dt className="first-letter:uppercase">{s}</dt>
                <dd className="font-mono">{bank.statusCounts[s]}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[13px] text-text-secondary">{bank.calibrating} soal masih di bawah 30 jawaban.</p>
          <h3 className="mt-5 text-[15px]">Temuan D5 yang terbuka</h3>
          {data.d5.length === 0 ? <p className="mt-1 text-sm text-text-secondary">Tidak ada.</p> : null}
          <ul className="mt-2 flex flex-col gap-1.5 text-sm">
            {data.d5.map((q) => (
              <li key={q.questionId}>
                <span className="font-mono">{q.questionId}</span> · {q.findings.map((f) => f.message).join("; ")}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg">Pemakaian, 4 minggu</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Sesi selesai" value={usage.sessionsEnded} context={`dari ${usage.sessionsStarted} dimulai`} />
          <Panel>
            <p className="text-[13px] text-text-secondary">Median durasi sesi</p>
            <p className="font-mono text-2xl">{fmtClock(usage.medianDurationSec)}</p>
          </Panel>
          <MetricCard label="Kartu sinyal dibuat" value={usage.signals} context="dari versi aturan aktif" />
          <MetricCard label="Ringkasan keluarga disetujui" value={usage.familyApproved} context="tautan yang dibuat mentor" />
        </div>
        <p className="mt-3.5 text-[13px] text-text-secondary">
          Apakah intervensi bekerja belum bisa dijawab dari data demo. Itu butuh uji coba dengan kelompok pembanding.
        </p>
      </section>
    </>
  );
}
