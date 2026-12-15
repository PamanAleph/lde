"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { RadioCards } from "@/components/arc/radio-cards/radio-cards";
import { LinkButton } from "@/shared/ui/LinkButton";
import { fmtClock } from "@/shared/ui/format";
import { getSessionResume } from "../actions";
import { landing, type Resumed } from "../tracker/resume";
import { useSession } from "../tracker/useSession";
import type { SessionView } from "../types";
import { EventLogDrawer, EventLogPanel } from "./EventLog";

/**
 * Always asks the server where the session stands, on first load, reload and back/forward restore, so a
 * reload continues the session and an ended or timed out one goes to its feedback.
 */
export function SessionScreen({ view }: { view: SessionView }) {
  const router = useRouter();
  const [epoch, setEpoch] = useState(0);
  const [resume, setResume] = useState<Resumed | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void getSessionResume(view.sessionId).then((result) => {
      if (!current) return;
      const next = landing(view.sessionId, result);
      if (next.kind === "ended") router.replace(next.to);
      else if (next.kind === "run") setResume(next.resume);
      else setError(next.message);
    });
    return () => {
      current = false;
    };
  }, [view.sessionId, epoch, router]);

  useEffect(() => {
    // Restored from the back/forward cache: the page is stale, so ask again and start a new tracker.
    const restored = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setResume(null);
      setEpoch((n) => n + 1);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  if (error) {
    return (
      <main className="mx-auto max-w-[720px] px-4 py-16">
        <Alert tone="danger" title="Sesi tidak bisa dibuka">
          {error}
        </Alert>
        <LinkButton className="mt-4" href="/student">
          Kembali ke beranda
        </LinkButton>
      </main>
    );
  }
  if (!resume) {
    return (
      <main className="mx-auto max-w-[720px] px-4 py-16" role="status">
        <p className="text-text-secondary">Membuka sesi</p>
      </main>
    );
  }
  return <SessionRunner key={epoch} view={view} resume={resume} />;
}

function SessionRunner({ view, resume }: { view: SessionView; resume: Resumed }) {
  const s = useSession(view, resume);
  const total = s.questions.length;
  const unanswered = total - s.answered.length;
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Move focus to the new question so keyboard and screen reader users follow along.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [s.index]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2 sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="ghost" size="sm" onClick={s.exit} disabled={s.locked}>
              Keluar sesi
            </Button>
            <div>
              <p className="font-medium">{view.title}</p>
              <p className="text-[13px] text-text-secondary">Mode latihan · sama untuk semua siswa, urutan opsi diacak</p>
            </div>
          </div>
          <nav aria-label={`Kemajuan: soal ${s.index + 1} dari ${total}`} className="flex flex-wrap">
            {s.questions.map((q, i) => {
              const done = s.answered.includes(q.questionId);
              const bar = i === s.index ? "h-2.5 bg-accent" : done ? "h-1.5 bg-foreground" : "h-1.5 bg-[var(--border-strong)]";
              return (
                <button
                  key={q.questionId}
                  type="button"
                  onClick={() => s.goTo(i)}
                  disabled={s.locked}
                  aria-current={i === s.index ? "step" : undefined}
                  aria-label={`Soal ${i + 1}, ${done ? "terkirim" : "belum dijawab"}`}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center"
                >
                  <span className={`w-7 rounded-[2px] ${bar}`} />
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-4">
            <p className="font-mono">
              <span data-testid="timer">{s.remaining === null ? "--:--" : fmtClock(s.remaining)}</span>{" "}
              <span className="text-[13px] text-text-secondary">tersisa</span>
            </p>
            <EventLogDrawer state={s.log} />
            {unanswered > 0 ? (
              <ConfirmMorph
                label="Selesai"
                prompt={`${unanswered} soal belum dijawab`}
                confirmLabel="Akhiri"
                cancelLabel="Batal"
                pendingLabel="Mengakhiri"
                doneLabel="Selesai"
                errorLabel="Gagal"
                retryLabel="Coba lagi"
                tone="neutral"
                disabled={s.locked}
                onConfirm={s.finish}
              />
            ) : (
              <Button onClick={s.finish} disabled={s.locked}>
                Selesai
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 items-stretch">
        <main className="flex min-w-0 flex-1 justify-center px-4 pt-10 pb-16 sm:px-8">
          <div className="w-full max-w-[720px]">
            <h1 ref={heading} tabIndex={-1} className="text-3xl leading-snug">
              {s.question.text}
            </h1>
            <p className="mt-2 font-mono text-[13px] text-text-secondary">
              Soal {s.index + 1} dari {total}
            </p>

            <div
              className="mt-7"
              onClickCapture={(e) => {
                const card = (e.target as HTMLElement).closest("[data-card]");
                if (card) s.reselect(Number(card.getAttribute("data-card")));
              }}
            >
              <RadioCards
                key={s.question.questionId}
                aria-label="Pilihan jawaban"
                layout="list"
                value={s.selected}
                onValueChange={s.select}
                disabled={s.locked || s.submitted}
                options={s.question.options.map((o, i) => ({
                  value: o.id,
                  label: <span className="font-mono text-lg">{o.text}</span>,
                  icon: <span className="font-mono">{String.fromCharCode(65 + i)}</span>,
                }))}
              />
            </div>

            {s.hintOpen ? (
              <div className="mt-5">
                <Alert tone="info" title="Petunjuk">
                  {s.question.hint}
                </Alert>
              </div>
            ) : null}

            {s.submitted ? (
              <div role="status" className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border p-4">
                <p>Jawaban terkirim. Benar atau salah dihitung server, jadi kamu akan melihatnya di akhir sesi.</p>
                {s.next !== null ? (
                  <Button variant="secondary" onClick={() => s.goTo(s.next!)} disabled={s.locked}>
                    Soal berikutnya
                  </Button>
                ) : (
                  <p className="text-[13px] text-text-secondary">Semua soal sudah terkirim. Tekan Selesai.</p>
                )}
              </div>
            ) : null}

            {s.elsewhere ? (
              <div className="mt-5">
                <Alert tone="info" title="Sesi dibuka di tab lain">
                  Lanjutkan di tab itu. Muat ulang halaman ini kalau ingin mengerjakan di sini.
                </Alert>
              </div>
            ) : null}

            {s.ending ? (
              <div className="mt-5">
                <Alert tone={s.sendFailed ? "danger" : "info"} title={s.ending === "waktu_habis" ? "Waktu habis" : "Sesi diakhiri"}>
                  {s.sendFailed ? "Data sesi belum terkirim semua." : "Mengirim data sesi"}
                </Alert>
                {s.sendFailed ? (
                  <Button className="mt-3" onClick={s.retry}>
                    Kirim ulang
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="mt-8 flex flex-wrap justify-between gap-3">
              <div className="flex flex-wrap gap-2.5">
                {s.index > 0 ? (
                  <Button variant="secondary" onClick={() => s.goTo(s.index - 1)} disabled={s.locked}>
                    Kembali ke soal {s.index}
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={s.openHint} disabled={s.locked || s.hintOpen}>
                  Buka petunjuk
                </Button>
                <Button variant="secondary" onClick={s.skip} disabled={s.locked || s.submitted || s.next === null}>
                  Lewati
                </Button>
              </div>
              <Button className="min-w-40" onClick={s.submit} disabled={s.locked || s.submitted || !s.selected}>
                Kirim jawaban
              </Button>
            </div>
          </div>
        </main>
        <EventLogPanel state={s.log} />
      </div>
    </div>
  );
}
