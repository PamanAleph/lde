"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { CopyButton } from "@/components/arc/copy-button/copy-button";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";
import { bannedTerms, FAMILY_MAX_CHARS } from "@/shared/domain";
import { FamilySummaryCard } from "@/shared/ui/FamilySummaryCard";
import { fmtDay } from "@/shared/ui/format";
import { approveFamilySummary } from "../actions";
import type { FamilyDraft, FamilyIndexRow } from "../types";

const STATUS: Record<FamilyIndexRow["status"], string> = { none: "", approved: " · disetujui", read: " · dibaca" };

export function FamilyEditor({ draft, index, mentorName }: { draft: FamilyDraft; index: FamilyIndexRow[]; mentorName: string }) {
  const router = useRouter();
  const [text, setText] = useState(draft.approved?.text ?? draft.draft);
  const [approved, setApproved] = useState<{ url: string; expiresAt: string } | null>(draft.approved);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const banned = bannedTerms(text);
  const tooLong = text.length > FAMILY_MAX_CHARS;
  const readAt = draft.approved?.readAt;

  return (
    <div className="flex flex-wrap items-start gap-10">
      <section className="min-w-0 flex-[999_1_560px]">
        <h1 className="text-4xl">
          {draft.studentName} · untuk {draft.guardianName}
        </h1>
        <p className="mt-2 text-[13px] text-text-secondary">Ringkasan keluarga · minggu {fmtDay(draft.weekOf)}</p>
        <div className="mt-4 max-w-xs">
          <Select
            label="Siswa"
            value={draft.studentId}
            onValueChange={(id) => router.push(`/mentor/family/${id}`)}
            options={index.map((r) => ({ value: r.studentId, label: `${r.name}${STATUS[r.status]}` }))}
          />
        </div>
        <p className="mt-4">Draf disusun dari sinyal yang sudah kamu setujui. Tanpa persetujuanmu, ringkasan ini tidak terkirim.</p>
        <div className="mt-4">
          <Textarea label="Draf ringkasan" rows={7} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="mt-1 flex flex-wrap justify-between gap-2 text-[13px] text-text-secondary">
          <p>Tiga bagian: kemajuan, satu fokus, satu cara mendukung di rumah.</p>
          <p className="font-mono">
            {text.length} / {FAMILY_MAX_CHARS} karakter
          </p>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {banned.length > 0 ? (
            <Alert tone="danger" title="Hapus istilah internal dulu sebelum menyetujui">
              {banned.join(", ")}
            </Alert>
          ) : null}
          {tooLong ? (
            <Alert tone="warning" title="Lebih panjang dari anjuran">
              Ringkasan di atas {FAMILY_MAX_CHARS} karakter sulit dibaca di ponsel.
            </Alert>
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button
            loading={pending}
            disabled={banned.length > 0 || text.trim() === ""}
            onClick={() =>
              start(async () => {
                setError(null);
                const result = await approveFamilySummary(draft.studentId, text.trim());
                if (result.ok) {
                  setApproved(result.data);
                  router.refresh();
                } else setError(result.error.message);
              })
            }
          >
            Setujui dan buat tautan
          </Button>
          <Button variant="secondary" onClick={() => setText(draft.draft)}>
            Kembalikan draf awal
          </Button>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {error}
          </p>
        ) : null}
        {approved ? (
          <div role="status" className="mt-4 rounded-2xl border border-border p-4">
            <p className="font-medium">
              Disetujui oleh {mentorName}
              {readAt ? ` · dibaca keluarga ${fmtDay(readAt)}` : ""}
            </p>
            <p className="mt-1 text-[13px] break-all text-text-secondary">
              Berlaku sampai {fmtDay(approved.expiresAt)}, tanpa login:{" "}
              <Link className="font-mono text-accent underline" href={approved.url} data-testid="family-link">
                {approved.url}
              </Link>
            </p>
            <div className="mt-2">
              <CopyButton value={approved.url} label="Salin tautan" />
            </div>
          </div>
        ) : null}
        <div className="mt-8">
          <h2 className="text-base">Sumber draf</h2>
          {draft.sources.length === 0 ? (
            <p className="mt-2 text-sm text-text-secondary">Belum ada sinyal yang disetujui.</p>
          ) : null}
          <ul className="mt-2 text-sm">
            {draft.sources.map((s) => (
              <li key={s} className="border-t border-border py-2">
                {s}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <aside aria-label="Pratinjau yang diterima keluarga" className="min-w-0 flex-[1_1_360px]">
        <p className="mb-2 text-[13px] text-text-secondary">Pratinjau yang diterima orang tua</p>
        <div className="rounded-[var(--radius-surface)] border border-border p-5">
          <FamilySummaryCard
            childName={draft.studentName}
            mentorName={mentorName}
            weekOf={draft.weekOf}
            text={text}
            expiresAt={approved?.expiresAt}
          />
        </div>
      </aside>
    </div>
  );
}
