"use client";

import { useState } from "react";
import { LineChart } from "@/components/arc/line-chart/line-chart";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { fmtDay, fmtNum } from "./format";

export type TrendTopic = { topicId: string; name: string; points: { at: string; spt: number }[] };

/** One topic at a time: topics have points on different dates, and the chart draws gaps as zero. */
export function TrendChart({ topics, references }: { topics: TrendTopic[]; references: { value: number; label: string }[] }) {
  const withData = topics.filter((t) => t.points.length > 0);
  const [selected, setSelected] = useState(withData[0]?.topicId ?? "");
  const topic = withData.find((t) => t.topicId === selected) ?? withData[0];
  if (!topic) return <p className="text-sm text-text-secondary">Belum ada data tren. Tren muncul setelah sesi selesai.</p>;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {withData.length > 1 ? (
        <SegmentedControl
          label="Pilih topik"
          value={topic.topicId}
          onValueChange={setSelected}
          options={withData.map((t) => ({ value: t.topicId, label: t.name }))}
        />
      ) : null}
      <LineChart
        label={`Skor topik ${topic.name}`}
        categoryLabel="Tanggal"
        data={topic.points.map((p, i) => ({
          key: `${p.at}-${i}`,
          label: fmtDay(p.at),
          axisLabel: fmtDay(p.at),
          values: { spt: p.spt, ...Object.fromEntries(references.map((r) => [`r${r.value}`, r.value])) },
        }))}
        series={[
          { key: "spt", label: topic.name },
          ...references.map((r) => ({
            key: `r${r.value}`,
            label: r.label,
            dashed: true,
            area: false,
            color: "var(--border-strong)",
          })),
        ]}
        formatValue={(v) => fmtNum(v, 0)}
        formatTick={(v) => fmtNum(v, 0)}
        curve="linear"
      />
    </div>
  );
}
