import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { KIND_LABEL } from "@/shared/domain";
import { fmtDay } from "@/shared/ui/format";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Panel } from "@/shared/ui/Panel";
import { TrendChart } from "@/shared/ui/TrendChart";
import type { StudentDetail } from "../types";
import { KIND_CODE, VERDICT_LABEL } from "./labels";
import { SessionTrails } from "./SessionTrails";

export function StudentDetailView({ student }: { student: StudentDetail }) {
  const open = student.signals.filter((s) => !s.decision);
  return (
    <>
      <Breadcrumb items={[{ label: "Kelas", href: "/mentor/class" }, { label: student.name }]} />
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">{student.name}</h1>
          <p className="mt-0.5 text-[13px] text-text-secondary">
            {student.sessionCount} sesi · {student.answerCount} jawaban
            {student.lastAt ? ` · terakhir ${fmtDay(student.lastAt)}` : ""}
          </p>
        </div>
        <LinkButton variant="secondary" href={`/mentor/family/${student.studentId}`}>
          Draf ringkasan keluarga
        </LinkButton>
      </div>

      <div className="mt-6 flex flex-wrap items-start gap-6">
        <Panel className="min-w-0 flex-[999_1_640px]">
          <h2 className="text-[17px]">Apakah SPT {student.name} naik per topik?</h2>
          <p className="mt-0.5 mb-3 text-[13px] text-text-secondary">
            Garis putus-putus: 80 (Menguasai) dan 50 (batas Belum paham).
          </p>
          <TrendChart
            topics={student.trend}
            references={[
              { value: 80, label: "Menguasai" },
              { value: 50, label: "Batas belum paham" },
            ]}
          />
        </Panel>
        <Panel className="flex-[1_1_300px]">
          <h2 className="text-[17px]">Riwayat sinyal dan keputusan</h2>
          {open.length + student.history.length === 0 ? (
            <p className="mt-2 text-sm text-text-secondary">Belum ada sinyal.</p>
          ) : null}
          <ol className="mt-2">
            {open.map((s) => (
              <li key={s.id} className="border-t border-border py-2.5">
                <p>
                  <span className="font-mono">{KIND_CODE[s.kind]}</span> {KIND_LABEL[s.kind]} · {s.topicName}
                </p>
                <p className="mt-0.5 text-[13px] text-text-secondary">
                  <LinkButton variant="ghost" size="sm" href={`/mentor/signals/${s.id}`}>
                    Menunggu keputusanmu{s.response ? " · siswa menanggapi" : ""}
                  </LinkButton>
                </p>
              </li>
            ))}
            {student.history.map((h) => (
              <li key={`${h.at}-${h.kind}-${h.topicName}`} className="border-t border-border py-2.5">
                <p>
                  <span className="font-mono">{KIND_CODE[h.kind]}</span> {h.topicName} · {fmtDay(h.at)}
                </p>
                <p className="mt-0.5 text-[13px] text-text-secondary">
                  {VERDICT_LABEL[h.verdict]}
                  {h.note ? ` · "${h.note}"` : ""}
                </p>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <div className="mt-6">
        <SessionTrails sessions={student.sessions} />
      </div>
    </>
  );
}

export function CompareView({ students }: { students: StudentDetail[] }) {
  return (
    <>
      <Breadcrumb items={[{ label: "Perlu perhatian", href: "/mentor" }, { label: "Bandingkan jejak" }]} />
      <h1 className="mt-2 text-4xl">Dua jejak berdampingan</h1>
      <p className="mt-1.5 text-[13px] text-text-secondary">Sama-sama benar, tetapi cara sampainya bisa sangat berbeda.</p>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {students.map((s) => (
          <div key={s.studentId} className="min-w-0">
            <h2 className="mb-2 text-xl">{s.name}</h2>
            <SessionTrails sessions={s.sessions} />
          </div>
        ))}
      </div>
    </>
  );
}
