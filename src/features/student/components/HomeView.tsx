import Link from "next/link";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Panel } from "@/shared/ui/Panel";
import { TrendChart } from "@/shared/ui/TrendChart";
import type { StudentHome } from "../types";
import { StartExamButton } from "./StartExamButton";
import { TopicMapView } from "./TopicMapView";

export function HomeView({ home }: { home: StudentHome }) {
  const { next, topError } = home;
  const example = topError?.examples[0];
  return (
    <>
      <div className="flex flex-wrap items-start gap-10">
        <section className="min-w-0 flex-[999_1_560px] rounded-[2rem] bg-foreground p-8 text-white [--accent-foreground:var(--lime-foreground)] [--accent-strong:#BDE63F] [--accent:var(--lime)] sm:p-10">
          <p className="inline-flex rounded-full bg-white/20 px-3.5 py-1.5 text-[13px] font-bold">Halo, {home.name}</p>
          <h1 className="mt-5 text-4xl leading-[1.05] sm:text-5xl">{next ? next.title : "Belum ada saran latihan"}</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85">
            {next ? next.reason : "Pilih salah satu paket di samping untuk mulai berlatih."}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {next ? <StartExamButton examId={next.examId}>Kerjakan {next.title}</StartExamButton> : null}
            {home.lastSessionId ? (
              <LinkButton variant="secondary" href={`/student/sessions/${home.lastSessionId}`}>
                Lihat umpan balik terakhir
              </LinkButton>
            ) : null}
          </div>
        </section>
        <Panel className="flex-[1_1_320px]">
          <h2 className="text-base">Paket ujian tersedia</h2>
          {home.exams.length === 0 ? <p className="mt-2 text-sm text-text-secondary">Belum ada paket yang aktif.</p> : null}
          <ul className="mt-2">
            {home.exams.map((exam) => (
              <li key={exam.examId} className="flex items-center justify-between gap-3 border-t border-border py-3">
                <div className="min-w-0">
                  <p className="font-medium">{exam.title}</p>
                  <p className="text-[13px] text-text-secondary">
                    {exam.questionCount} soal · {Math.round(exam.timeLimitSec / 60)} mnt · dikerjakan {exam.timesDone}×
                  </p>
                </div>
                <StartExamButton
                  variant="secondary"
                  examId={exam.examId}
                  label={`${exam.timesDone ? "Ulangi" : "Mulai"} ${exam.title}`}
                >
                  {exam.timesDone ? "Ulangi" : "Mulai"}
                </StartExamButton>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <section className="mt-14">
        <h2 className="text-2xl">Peta topikmu</h2>
        <p className="mt-1 text-[13px] text-text-secondary">
          Bukan nilai rapor. Ini gambaran dari latihanmu sendiri, tanpa perbandingan dengan teman.
        </p>
        <div className="mt-4">
          <TopicMapView map={home.topicMap} />
        </div>
      </section>

      <div className="mt-14 flex flex-wrap items-start gap-10">
        <section className="min-w-0 flex-[999_1_560px]">
          <h2 className="text-lg">Apakah kamu makin kuat di tiap topik? 4 minggu terakhir</h2>
          <p className="mt-1 mb-3 text-[13px] text-text-secondary">
            Skor topik 0 sampai 100. Garis putus-putus di 80: batas &quot;sudah kuat&quot;.
          </p>
          <TrendChart
            topics={home.trend.map((t) => ({ ...t, points: t.points.map((p) => ({ at: p.week, spt: p.spt })) }))}
            references={[{ value: 80, label: "Batas sudah kuat" }]}
          />
        </section>
        <section className="min-w-0 flex-[1_1_300px]">
          <h2 className="text-lg">Kesalahan berpikir yang paling sering</h2>
          {topError ? (
            <>
              <Panel className="mt-3">
                <p className="font-medium">{topError.label}</p>
                {example ? (
                  <p className="mt-2 font-mono text-sm">
                    {example.questionText} → {example.chosen}
                  </p>
                ) : null}
                <p className="mt-2 text-[13px] text-text-secondary">
                  Muncul di {topError.count} jawaban salahmu. {topError.explanation}
                </p>
              </Panel>
              <p className="mt-3 text-[13px] text-text-secondary">
                Merasa label ini tidak tepat?{" "}
                <Link href="/student/me/data" className="text-accent underline">
                  Beri tanggapan
                </Link>
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-text-secondary">Belum ada pola kesalahan yang menonjol.</p>
          )}
        </section>
      </div>
    </>
  );
}
