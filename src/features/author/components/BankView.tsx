"use client";

import Link from "next/link";
import { useState } from "react";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import type { QuestionStatus } from "@/shared/domain";
import { fmtNum } from "@/shared/ui/format";
import { LinkButton } from "@/shared/ui/LinkButton";
import { PageHeader } from "@/shared/ui/PageHeader";
import type { QuestionBank } from "../types";
import { D5_LABEL, LEVEL, STATUSES } from "./labels";
import { StatusBadge } from "./StatusBadge";

export function BankView({ bank }: { bank: QuestionBank }) {
  const [status, setStatus] = useState("all");
  const [topic, setTopic] = useState("all");
  const rows = bank.rows.filter((r) => (status === "all" || r.status === status) && (topic === "all" || r.topicName === topic));
  const flagged = bank.rows.filter((r) => r.findings.length > 0);

  return (
    <>
      <PageHeader
        title="Bank soal"
        description={`${bank.total} soal · ${bank.topics.length} topik · setiap opsi salah wajib punya tag miskonsepsi. Statistik muncul setelah 30 jawaban.`}
        action={<LinkButton href="/author/questions/new">Tulis soal baru</LinkButton>}
      />

      {flagged.length > 0 ? (
        <section
          aria-label="Perlu ditinjau"
          className="mt-6 rounded-[var(--radius-surface)] border border-[var(--border-strong)] bg-[color-mix(in_oklab,var(--warning)_10%,var(--surface))] p-5"
        >
          <p className="font-medium">{flagged.length} soal punya temuan D5</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {flagged.map((r) => (
              <li key={r.id}>
                <Link className="underline" href={`/author/questions/${r.id}`}>
                  <span className="font-mono">{r.id}</span>
                </Link>{" "}
                · {r.findings.map((f) => f.message).join("; ")}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl
            label="Status"
            value={status}
            onValueChange={setStatus}
            options={[
              { value: "all", label: `Semua ${bank.total}` },
              ...STATUSES.map((s: QuestionStatus) => ({ value: s, label: `${s} ${bank.statusCounts[s]}` })),
            ]}
          />
        </div>
        <Select
          label="Topik"
          value={topic}
          onValueChange={setTopic}
          options={[{ value: "all", label: "Semua topik" }, ...bank.topics.map((t) => ({ value: t.name, label: t.name }))]}
        />
      </div>

      <div className="mt-4 overflow-x-auto">
        <SortableDataTable
          caption="Daftar soal"
          rows={rows}
          rowKey="id"
          itemName={{ one: "soal", other: "soal" }}
          emptyMessage="Tidak ada soal dengan filter ini"
          columns={[
            {
              key: "text",
              label: "Soal",
              width: 320,
              render: (_, r) => (
                <>
                  <Link className="font-mono text-xs text-accent underline" href={`/author/questions/${r.id}`}>
                    {r.id}
                  </Link>
                  <p className="mt-0.5 whitespace-normal">{r.text}</p>
                </>
              ),
            },
            { key: "subtopicName", label: "Subtopik", sortable: true },
            { key: "status", label: "Status", sortable: true, render: (_, r) => <StatusBadge status={r.status} /> },
            {
              key: "difficultyAuthor",
              label: "Kesulitan penulis → nyata",
              sortable: true,
              render: (_, r) => `${LEVEL[r.difficultyAuthor]} → ${r.difficultyReal ? LEVEL[r.difficultyReal] : "belum ada"}`,
            },
            {
              key: "discrimination",
              label: "Daya pembeda",
              numeric: true,
              sortable: true,
              render: (_, r) => (r.discrimination === null ? "-" : fmtNum(r.discrimination, 2)),
            },
            { key: "n", label: "Jawaban", numeric: true, sortable: true },
            { key: "findings", label: "Temuan", render: (_, r) => r.findings.map((f) => D5_LABEL[f.code]).join(", ") || "-" },
          ]}
        />
      </div>
      <p className="mt-2.5 text-[13px] text-text-secondary">
        Menampilkan <span className="font-mono">{rows.length}</span> soal. Kesulitan nyata: proporsi benar &lt; 0,4 sulit, 0,4
        sampai 0,75 sedang, di atasnya mudah.
      </p>
    </>
  );
}
