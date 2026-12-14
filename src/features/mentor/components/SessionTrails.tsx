"use client";

import { useState } from "react";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { fmtDay } from "@/shared/ui/format";
import { Panel } from "@/shared/ui/Panel";
import type { SessionTrail } from "../types";
import { AnswerTimeline } from "./AnswerTimeline";

export function SessionTrails({ sessions }: { sessions: SessionTrail[] }) {
  const ordered = [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  const [selected, setSelected] = useState(ordered[0]?.sessionId ?? "");
  const session = ordered.find((s) => s.sessionId === selected) ?? ordered[0];
  return (
    <Panel>
      {session ? (
        <>
          <h2 className="text-[17px]">
            Jejak jawaban · {session.examTitle}, {fmtDay(session.endedAt)}
          </h2>
          <p className="mt-0.5 mb-3 text-[13px] text-text-secondary">
            Setiap titik adalah klik opsi; titik terakhir adalah jawaban yang dikirim. Sumbu: detik waktu aktif.
          </p>
          {ordered.length > 1 ? (
            <div className="mb-3 max-w-full overflow-x-auto">
              <SegmentedControl
                label="Pilih sesi"
                value={session.sessionId}
                onValueChange={setSelected}
                options={ordered.map((s) => ({ value: s.sessionId, label: fmtDay(s.endedAt) }))}
              />
            </div>
          ) : null}
          <AnswerTimeline key={session.sessionId} answers={session.answers} />
        </>
      ) : (
        <p className="text-sm text-text-secondary">Belum ada sesi yang selesai.</p>
      )}
    </Panel>
  );
}
