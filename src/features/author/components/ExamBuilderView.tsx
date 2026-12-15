"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { NumberField } from "@/components/arc/number-field/number-field";
import { Select } from "@/components/arc/select/select";
import { Panel } from "@/shared/ui/Panel";
import { saveExam } from "../actions";
import type { ExamBuilder, ExamQ } from "../types";
import { LEVEL } from "./labels";

export function ExamBuilderView({ builder }: { builder: ExamBuilder }) {
  const router = useRouter();
  const [items, setItems] = useState<ExamQ[]>(builder.questions);
  const [minutes, setMinutes] = useState(Math.round(builder.timeLimitSec / 60));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const title = builder.exams.find((e) => e.id === builder.examId)?.title ?? "Paket ujian";
  const taken = new Set(items.map((q) => q.questionId));
  const pool = [...builder.available, ...builder.questions].filter(
    (q, i, all) => !taken.has(q.questionId) && all.findIndex((o) => o.questionId === q.questionId) === i,
  );
  const coverage = Object.entries(
    items.reduce<Record<string, number>>((acc, q) => ({ ...acc, [q.subtopicName]: (acc[q.subtopicName] ?? 0) + 1 }), {}),
  );

  const change = (next: ExamQ[]) => {
    setItems(next);
    setMessage(null);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    change(next);
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">{title}</h1>
          <p className="mt-2 text-[13px] text-text-secondary">
            Satu paket untuk semua siswa. Urutan soal tetap; urutan opsi diacak per sesi supaya bias posisi tetap terdeteksi.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="Paket ujian"
            value={builder.examId}
            onValueChange={(id) => router.push(`/author/exams?exam=${id}`)}
            options={builder.exams.map((e) => ({ value: e.id, label: e.title }))}
          />
          <NumberField label="Batas waktu (menit)" min={1} max={180} value={minutes} onValueChange={setMinutes} />
          <Button
            loading={pending}
            disabled={items.length === 0}
            onClick={() =>
              start(async () => {
                const result = await saveExam({
                  examId: builder.examId,
                  timeLimitSec: minutes * 60,
                  questionIds: items.map((q) => q.questionId),
                });
                setMessage(
                  result.ok
                    ? { ok: true, text: `Paket tersimpan dengan ${items.length} soal. Sesi yang sudah berjalan tetap memakai susunan lama.` }
                    : { ok: false, text: result.error.message },
                );
                if (result.ok) router.refresh();
              })
            }
          >
            Simpan paket
          </Button>
        </div>
      </div>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={`mt-3 text-sm ${message.ok ? "" : "text-danger"}`}>
          {message.text}
        </p>
      ) : null}

      <div className="mt-7 flex flex-wrap items-start gap-8">
        <section aria-label="Susunan paket" className="min-w-0 flex-[999_1_560px]">
          <div className="flex justify-between">
            <h2 className="text-[17px]">Susunan soal</h2>
            <p className="font-mono text-[13px] text-text-secondary">{items.length} soal</p>
          </div>
          {items.length === 0 ? <EmptyState title="Paket kosong" description="Tambahkan soal dari bank di samping." /> : null}
          <ol className="mt-2">
            {items.map((q, i) => (
              <li key={q.questionId} className="flex items-center gap-4 border-t border-border py-3">
                <span className="w-6 font-mono">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p>{q.text}</p>
                  <p className="text-[13px] text-text-secondary">
                    <span className="font-mono">{q.questionId}</span> · {q.subtopicName} · kesulitan {LEVEL[q.difficulty]}
                    {q.flagged ? <span className="font-medium text-warning"> · ditandai D5</span> : null}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" aria-label={`Naikkan soal ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Turunkan soal ${i + 1}`}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus soal ${i + 1}`}
                    onClick={() => change(items.filter((x) => x.questionId !== q.questionId))}
                  >
                    <X size={16} />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <Panel aria-label="Cakupan">
            <h2 className="text-base">Cakupan paket</h2>
            <dl className="mt-2">
              {coverage.map(([name, n]) => (
                <div key={name} className="flex justify-between border-t border-border py-1.5 text-sm">
                  <dt>{name}</dt>
                  <dd className="font-mono">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2.5 text-[13px] text-text-secondary">
              D1 membutuhkan soal sedang dan sulit untuk membedakan menebak dari menguasai. Saat ini:{" "}
              <span className="font-mono">{items.filter((q) => q.difficulty >= 2).length}</span> soal sedang atau sulit.
            </p>
          </Panel>
          <Panel aria-label="Tambah dari bank">
            <h2 className="text-base">Tambah dari bank soal</h2>
            <p className="mt-0.5 text-[13px] text-text-secondary">Hanya soal aktif atau kalibrasi, topik yang sama.</p>
            {pool.length === 0 ? <p className="mt-2 text-sm">Tidak ada soal lain yang bisa ditambahkan.</p> : null}
            <ul className="mt-2 max-h-[480px] overflow-y-auto">
              {pool.map((q) => (
                <li key={q.questionId} className="flex items-center gap-3 border-t border-border py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{q.text}</p>
                    <p className="text-[13px] text-text-secondary">
                      <span className="font-mono">{q.questionId}</span> · {q.subtopicName}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" aria-label={`Tambah ${q.questionId}`} onClick={() => change([...items, q])}>
                    Tambah
                  </Button>
                </li>
              ))}
            </ul>
            <Link className="mt-2 inline-block text-sm text-accent underline" href="/author">
              Buka bank soal lengkap
            </Link>
          </Panel>
        </div>
      </div>
    </>
  );
}
