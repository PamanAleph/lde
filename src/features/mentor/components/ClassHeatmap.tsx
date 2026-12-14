import Link from "next/link";
import { Fragment } from "react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import { KIND_LABEL, SEGMENT_LABEL, type Segment, type SignalKind } from "@/shared/domain";
import { Panel } from "@/shared/ui/Panel";
import { SEGMENT_BG } from "@/shared/ui/SegmentBadge";
import type { ClassMap } from "../types";
import { KIND_CODE } from "./labels";

const SEGMENTS: Segment[] = ["mastered", "slow", "growing", "weak", "insufficient"];
const CODES: SignalKind[] = ["D1", "D2", "D3", "D4", "D1_VERIFY"];

export function ClassHeatmap({ map }: { map: ClassMap }) {
  if (map.rows.length === 0 || map.columns.length === 0) {
    return <EmptyState title="Peta kelas masih kosong" description="Peta terisi setelah ada sesi yang selesai." />;
  }
  const totals = map.columns.map((_, i) => map.rows.filter((r) => r.cells[i]?.segment === "weak").length);
  const worst = totals.indexOf(Math.max(...totals));
  const thin = map.columns
    .map((c, i) => ({ name: c.name, n: map.rows.filter((r) => r.cells[i]?.segment === "insufficient").length }))
    .sort((a, b) => b.n - a.n)[0]!;

  return (
    <div className="flex flex-wrap items-start gap-10">
      <section className="min-w-0 flex-[999_1_760px]">
        <h1 className="text-3xl">Peta kelas</h1>
        <p className="mt-1.5 text-[13px] text-text-secondary">
          {map.rows.length} siswa · {map.columns.length} subtopik. Warna = segmen; kode di sel = penanda deteksi. Klik sel untuk
          membuka jejak siswa.
        </p>
        <ul className="mt-4 flex flex-wrap gap-4 text-[13px]">
          {SEGMENTS.map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={`size-3.5 rounded-[3px] ${SEGMENT_BG[s]}`} />
              {SEGMENT_LABEL.mentor[s]}
            </li>
          ))}
        </ul>
        <div className="mt-4 overflow-x-auto pb-1">
          <table aria-label="Peta kelas" className="w-full min-w-[720px] table-fixed border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="w-24">
                  <span className="sr-only">Siswa</span>
                </th>
                {map.columns.map((c, i) => (
                  <th key={c.subtopicId} scope="col" className="text-left align-bottom text-xs text-text-secondary">
                    {map.columns[i - 1]?.topicName !== c.topicName ? (
                      <span className="block text-foreground">{c.topicName}</span>
                    ) : null}
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {map.rows.map((row) => (
                <tr key={row.studentId}>
                  <th scope="row" className="truncate text-left text-[13px]">
                    <Link href={`/mentor/students/${row.studentId}`}>{row.name}</Link>
                  </th>
                  {map.columns.map((column, i) => {
                    const cell = row.cells[i] ?? { segment: "insufficient" as const, flags: [] };
                    const flags = cell.flags.map((f) => KIND_CODE[f]).filter(Boolean).join(" ");
                    const label = [
                      `${row.name}, ${column.name}: ${SEGMENT_LABEL.mentor[cell.segment]}`,
                      ...cell.flags.map((f) => KIND_LABEL[f]),
                    ].join(", ");
                    const ink =
                      cell.segment === "mastered" || cell.segment === "weak"
                        ? "text-[var(--accent-foreground)]"
                        : "text-foreground";
                    return (
                      <td key={column.subtopicId}>
                        <Tooltip content={label}>
                          <Link
                            href={`/mentor/students/${row.studentId}`}
                            aria-label={label}
                            className={`flex h-7 items-center justify-center rounded-[4px] font-mono text-[11px] font-medium ${SEGMENT_BG[cell.segment]} ${ink} ${flags ? "outline-2 -outline-offset-2 outline-foreground" : ""}`}
                          >
                            {flags}
                          </Link>
                        </Tooltip>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th scope="row" className="pt-2 text-left text-[13px] text-text-secondary">
                  Belum paham
                </th>
                {totals.map((t, i) => (
                  <td key={map.columns[i]!.subtopicId} className="pt-2 text-center font-mono text-[13px]">
                    {t}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
        <Panel>
          <h2 className="text-base">Yang terlihat dari peta ini</h2>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            <li>
              {totals[worst]! > 0 ? (
                <>
                  {map.columns[worst]!.name} paling berat: <strong>{totals[worst]}</strong> siswa belum paham.
                </>
              ) : (
                "Tidak ada subtopik dengan siswa belum paham."
              )}
            </li>
            {thin.n > 0 ? (
              <li>
                Data {thin.name} masih tipis untuk {thin.n} siswa.
              </li>
            ) : null}
          </ul>
          <Link className="mt-3 inline-block text-sm text-accent underline" href="/mentor/groups">
            Lihat kelompok remedial
          </Link>
        </Panel>
        <Panel>
          <h2 className="text-base">Kode penanda</h2>
          <dl className="mt-2 grid grid-cols-[32px_1fr] gap-y-1 text-sm">
            {CODES.map((k) => (
              <Fragment key={k}>
                <dt className="font-mono">{KIND_CODE[k]}</dt>
                <dd>{KIND_LABEL[k]}</dd>
              </Fragment>
            ))}
          </dl>
        </Panel>
      </aside>
    </div>
  );
}
