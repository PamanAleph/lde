"use client";

import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import { fmtDay } from "@/shared/ui/format";
import type { SignalDetail } from "../types";

export function EvidenceTable({ evidence }: { evidence: SignalDetail["evidence"] }) {
  return (
    <SortableDataTable
      caption="Jawaban bukti"
      rows={evidence.map((e) => ({
        id: e.answerId,
        endedAt: e.endedAt,
        question: e.questionText,
        chosen: e.chosen,
        correct: e.correct,
        activeSec: Math.round(e.activeSec),
        changes: e.changes,
      }))}
      rowKey="id"
      itemName={{ one: "jawaban", other: "jawaban" }}
      emptyMessage="Tidak ada jawaban bukti"
      columns={[
        { key: "endedAt", label: "Sesi", sortable: true, render: (v) => fmtDay(String(v)) },
        { key: "question", label: "Soal" },
        { key: "chosen", label: "Dipilih" },
        { key: "correct", label: "Kunci" },
        { key: "activeSec", label: "Waktu aktif (dtk)", numeric: true, sortable: true },
        { key: "changes", label: "Ganti", numeric: true, sortable: true },
      ]}
    />
  );
}
