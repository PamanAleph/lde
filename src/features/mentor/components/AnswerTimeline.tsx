import { fmtNum } from "@/shared/ui/format";
import type { AnswerTrail } from "../types";

const GRID = "grid grid-cols-[minmax(0,2fr)_minmax(160px,3fr)] items-center gap-3 md:grid-cols-[minmax(0,2fr)_minmax(200px,4fr)_minmax(0,1fr)]";

/** One row per answer: every option click on an active-time axis, the last one being the submitted answer. */
export function AnswerTimeline({ answers }: { answers: AnswerTrail[] }) {
  if (answers.length === 0) return <p className="text-sm text-text-secondary">Tidak ada jawaban di sesi ini.</p>;
  const longest = Math.max(...answers.map((a) => Math.max(a.submittedAtSec, a.activeSec)));
  const max = Math.max(4, Math.ceil(longest / 4) * 4);
  const left = (sec: number) => `${Math.min(100, Math.max(0, (sec / max) * 100))}%`;

  return (
    <div>
      <ul className="flex flex-wrap gap-4 text-[13px] text-text-secondary">
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-full border-2 border-text-secondary" />
          pilihan sementara
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-success" />
          dikirim, benar
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-[2px] bg-segment-weak" />
          dikirim, salah
        </li>
        <li className="flex items-center gap-1.5">
          <span className="font-mono">P</span>petunjuk dibuka
        </li>
      </ul>

      <div className={`mt-3 ${GRID} text-[13px] text-text-secondary`} aria-hidden="true">
        <span>Soal</span>
        <span className="flex justify-between font-mono">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i}>{(max / 4) * i}</span>
          ))}
        </span>
        <span className="hidden md:block">Tag salah · dtk</span>
      </div>

      <ol>
        {answers.map((a) => {
          const earlier = a.selections.slice(0, -1);
          const summary = [
            `Soal ${a.position}, ${a.isCorrect ? "benar" : "salah"}`,
            `pilihan: ${a.selections.map((s) => `${s.optionText} pada ${Math.round(s.atSec)} detik`).join(", ")}`,
            `dikirim pada ${Math.round(a.submittedAtSec)} detik`,
            a.helpAtSec.length ? "petunjuk dibuka" : "",
          ]
            .filter(Boolean)
            .join("; ");
          return (
            <li key={a.answerId} className={`${GRID} border-t border-border py-2`}>
              <span className="text-[13px]">
                <span className="font-mono">{a.position}</span> · {a.questionText}
                <span className="block text-text-secondary">
                  {a.chosen}
                  {a.isCorrect ? "" : ` (kunci ${a.correct})`}
                  {a.disrupted ? " · terganggu" : ""}
                </span>
              </span>
              <div className="relative h-7">
                <span className="sr-only">{summary}</span>
                <div aria-hidden="true">
                  <div
                    className="absolute top-[11px] left-0 h-1.5 rounded-[2px] bg-[var(--accent-subtle)]"
                    style={{ width: left(a.submittedAtSec) }}
                  />
                  {earlier.map((s, i) => (
                    <span
                      key={i}
                      title={`${s.optionText}, ${fmtNum(s.atSec)} dtk`}
                      className="absolute top-[7px] -ml-[7px] size-3.5 rounded-full border-2 border-text-secondary bg-surface"
                      style={{ left: left(s.atSec) }}
                    />
                  ))}
                  <span
                    title={`Dikirim ${fmtNum(a.submittedAtSec)} dtk`}
                    className={`absolute top-[7px] -ml-[7px] size-3.5 ${a.isCorrect ? "rounded-full bg-success" : "rounded-[2px] bg-segment-weak"}`}
                    style={{ left: left(a.submittedAtSec) }}
                  />
                  {a.helpAtSec.map((h, i) => (
                    <span
                      key={i}
                      title={`Petunjuk ${fmtNum(h)} dtk`}
                      className="absolute -top-0.5 -ml-[7px] rounded-[3px] border border-[var(--border-strong)] bg-surface px-0.5 font-mono text-[10px]"
                      style={{ left: left(h) }}
                    >
                      P
                    </span>
                  ))}
                </div>
              </div>
              <span className="col-span-2 font-mono text-xs md:col-span-1">
                {a.misconceptionCode ? <span className="text-danger">{a.misconceptionCode} · </span> : null}
                {fmtNum(a.activeSec)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
