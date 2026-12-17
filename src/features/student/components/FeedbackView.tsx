import { Check, X } from "lucide-react";
import Link from "next/link";
import { Alert } from "@/components/arc/alert/alert";
import { fmtClock, fmtDayTime } from "@/shared/ui/format";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Panel } from "@/shared/ui/Panel";
import type { SessionResult } from "../types";
import { StartExamButton } from "./StartExamButton";
import { TopicMapView } from "./TopicMapView";

export function FeedbackView({ result }: { result: SessionResult }) {
  const [good, improve, next] = result.feedback;
  const { topError } = result;
  return (
    <>
      <p className="text-[13px] text-text-secondary">
        {result.title} · selesai {fmtDayTime(result.endedAt)} · durasi {fmtClock(result.durationSec)}
      </p>

      {result.endReason === "waktu_habis" ? (
        <Alert className="mt-4" tone="warning" title="Waktu habis" data-testid="end-reason">
          Jawaban yang sudah dikirim ikut dinilai
        </Alert>
      ) : result.endReason === "ditinggalkan" ? (
        <Alert className="mt-4" tone="info" title="Sesi ditinggalkan sebelum selesai" data-testid="end-reason" />
      ) : null}

      <div className="mt-4 flex flex-wrap items-start gap-10">
        <section
          className="min-w-0 flex-[999_1_600px] rounded-[2rem] bg-foreground p-8 text-white [--accent-foreground:var(--lime-foreground)] [--accent-strong:#BDE63F] [--accent:var(--lime)] sm:p-10"
          data-testid="feedback"
        >
          <h1 className="text-4xl leading-[1.1]">{good}</h1>
          <p className="mt-4 max-w-2xl text-white/90">{improve}</p>
          <p className="mt-2 max-w-2xl text-white/90">{next}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <StartExamButton examId={result.retryExamId}>Kerjakan lagi</StartExamButton>
            <LinkButton variant="secondary" href="/student">
              Kembali ke beranda
            </LinkButton>
          </div>
        </section>
        <Panel className="flex-[1_1_240px]">
          <p className="text-[13px] text-text-secondary">Jawaban benar</p>
          <p className="font-mono text-4xl">
            {result.correct}
            <span className="text-lg text-text-secondary"> / {result.total}</span>
          </p>
          <p className="mt-2.5 text-[13px] text-text-secondary">
            Tidak ada peringkat. Halaman ini hanya membandingkan kamu dengan latihanmu sendiri.
          </p>
        </Panel>
      </div>

      <section className="mt-12">
        <h2 className="text-lg">Jawaban per soal</h2>
        <ol className="mt-3 grid grid-cols-5 gap-2 md:grid-cols-10">
          {result.answers.map((a) => (
            <li key={a.position} className="flex flex-col items-center gap-1.5 rounded-2xl border border-border py-3">
              <span className="font-mono text-[13px] text-text-secondary">{a.position}</span>
              {a.isCorrect === null ? (
                <span className="flex size-5 items-center justify-center rounded-full border border-dashed border-[var(--border-strong)]">
                  <span className="sr-only">tidak dijawab</span>
                </span>
              ) : (
                <span
                  role="img"
                  aria-label={a.isCorrect ? "benar" : "salah"}
                  className={`flex size-5 items-center justify-center rounded-full text-background ${a.isCorrect ? "bg-success" : "bg-segment-weak"}`}
                >
                  {a.isCorrect ? <Check size={13} /> : <X size={13} />}
                </span>
              )}
              <span className="font-mono text-[13px] text-text-secondary">
                {a.activeSec === null ? "-" : `${Math.round(a.activeSec)} dtk`}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-12 flex flex-wrap items-start gap-10">
        <section className="min-w-0 flex-[999_1_600px]">
          <h2 className="text-lg">Kesalahan berpikir yang paling sering</h2>
          {topError ? (
            <>
              <p className="mt-2 font-medium">{topError.label}</p>
              <p className="mt-1 text-[13px] text-text-secondary">
                Muncul di {topError.count} jawaban salahmu. {topError.explanation}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {topError.examples.map((ex, i) => (
                  <Panel key={i}>
                    <p className="font-mono text-lg">{ex.questionText}</p>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                      <dt className="text-[13px] text-text-secondary">Jawabanmu</dt>
                      <dd className="font-mono">{ex.chosen}</dd>
                      <dt className="text-[13px] text-text-secondary">Seharusnya</dt>
                      <dd className="font-mono">{ex.correct}</dd>
                    </dl>
                  </Panel>
                ))}
              </div>
              <p className="mt-3.5 text-[13px] text-text-secondary">
                Ini dugaan dari pola pilihanmu, bukan penilaian akhir. Mentormu akan melihatnya juga. Kalau menurutmu tidak
                tepat,{" "}
                <Link href="/student/me/data" className="text-accent underline">
                  sampaikan tanggapanmu
                </Link>
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-text-secondary">Tidak ada pola kesalahan yang menonjol di sesi ini.</p>
          )}
        </section>
        <section className="min-w-0 flex-[1_1_320px]">
          <h2 className="mb-3 text-lg">Peta topik setelah sesi ini</h2>
          <TopicMapView map={result.topicMap} columns={false} />
        </section>
      </div>
    </>
  );
}
