"use client";

import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import type { EndReason } from "@/shared/domain";
import type { EventType } from "@/shared/events";
import { fmtClock, fmtDay } from "@/shared/ui/format";
import { Panel } from "@/shared/ui/Panel";
import type { MyData } from "../types";
import { ResponseForm } from "./ResponseForm";

const MEANING: Record<EventType, string> = {
  session_start: "Sesi dimulai",
  session_end: "Sesi selesai atau ditinggalkan",
  question_shown: "Soal tampil di layarmu",
  option_selected: "Kamu mengklik sebuah opsi",
  answer_submitted: "Kamu mengirim jawaban",
  focus_lost: "Tab atau aplikasi sempat tidak aktif",
  focus_regained: "Kamu kembali ke tab atau aplikasi",
  help_opened: "Kamu membuka petunjuk atau pembahasan",
  question_skipped: "Kamu melewati soal",
  question_revisited: "Kamu kembali ke sebuah soal",
};

const END: Record<EndReason, string> = { selesai: "selesai", waktu_habis: "waktu habis", ditinggalkan: "ditinggalkan" };

export function MyDataView({ data }: { data: MyData }) {
  return (
    <>
      <h1 className="text-4xl">Data yang tercatat tentang kamu</h1>
      <p className="mt-2 max-w-3xl">
        Semua yang dipakai sistem untuk memberi saran ada di sini. Di catatan, kamu disebut{" "}
        <span className="font-mono">{data.pseudonym}</span>; nama aslimu hanya disimpan di satu tabel akun.
      </p>

      <div className="mt-8 flex flex-wrap items-start gap-10">
        <section className="min-w-0 flex-[999_1_560px]">
          <h2 className="mb-3 text-lg">Jumlah event per jenis, {data.sessions.length} sesi</h2>
          <SortableDataTable
            caption="Jumlah event per jenis"
            rows={data.eventCounts.map((e) => ({ type: e.type, meaning: MEANING[e.type], count: e.count }))}
            rowKey="type"
            itemName={{ one: "jenis", other: "jenis" }}
            emptyMessage="Belum ada event tercatat"
            columns={[
              { key: "type", label: "Event", render: (v) => <span className="font-mono">{String(v)}</span> },
              { key: "meaning", label: "Artinya" },
              { key: "count", label: "Jumlah", numeric: true, sortable: true },
            ]}
          />
          <p className="mt-2.5 text-[13px] text-text-secondary">
            Tidak pernah dicatat: posisi mouse, ketikan, kamera, mikrofon, rekaman layar.
          </p>

          <h2 className="mt-9 text-lg">Siapa bisa melihat apa</h2>
          <dl className="mt-2">
            {data.visibility.map((v) => (
              <div key={v.who} className="grid grid-cols-[140px_1fr] gap-4 border-t border-border py-2.5">
                <dt className="font-medium">{v.who}</dt>
                <dd>{v.what}</dd>
              </div>
            ))}
          </dl>
        </section>

        <aside className="min-w-0 flex-[1_1_340px]">
          <h2 className="text-lg">Label tentang kamu</h2>
          <p className="mt-1 text-[13px] text-text-secondary">Ini dugaan, bukan keputusan. Tanggapanmu tampil di kartu mentor.</p>
          {data.labels.length === 0 ? <p className="mt-3 text-sm">Belum ada label tentang kamu.</p> : null}
          {data.labels.map((label) => (
            <Panel key={label.flagId} className="mt-3">
              <p className="text-[13px] text-text-secondary">{label.topicName}</p>
              <p className="mt-0.5 font-medium">{label.text}</p>
              <p className="mt-1.5 text-[13px] text-text-secondary">{label.basis}</p>
              {label.response ? (
                <p className="mt-3 rounded-2xl bg-surface-muted p-3 text-sm">
                  Tanggapanmu, {fmtDay(label.response.createdAt)}: &quot;{label.response.text}&quot;
                </p>
              ) : (
                <ResponseForm flagId={label.flagId} />
              )}
            </Panel>
          ))}
        </aside>
      </div>

      <section className="mt-11">
        <h2 className="text-lg">Sesi yang tercatat</h2>
        <p className="mb-3 text-[13px] text-text-secondary">Event mentah disimpan paling lama 12 bulan (usulan, belum final).</p>
        <SortableDataTable
          caption="Sesi yang tercatat"
          rows={data.sessions}
          rowKey="sessionId"
          itemName={{ one: "sesi", other: "sesi" }}
          emptyMessage="Belum ada sesi"
          columns={[
            { key: "endedAt", label: "Tanggal", sortable: true, render: (v) => (v ? fmtDay(String(v)) : "berjalan") },
            { key: "examTitle", label: "Paket ujian" },
            { key: "durationSec", label: "Durasi", render: (v) => (v === null ? "-" : fmtClock(Number(v))) },
            { key: "endReason", label: "Berakhir karena", render: (v) => (v ? END[v as EndReason] : "-") },
            { key: "events", label: "Event", numeric: true, sortable: true },
          ]}
        />
      </section>
    </>
  );
}
