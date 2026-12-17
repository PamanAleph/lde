"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";
import type { QuestionStatus } from "@/shared/domain";
import { saveQuestion, setQuestionStatus } from "../actions";
import type { FormOptions, Level, SaveQuestionInput } from "../types";
import { STATUSES } from "./labels";

type Option = SaveQuestionInput["options"][number] & { key: number };

export function QuestionForm({
  initial,
  options: form,
  status,
  version,
}: {
  initial?: SaveQuestionInput;
  options: FormOptions;
  status?: QuestionStatus;
  version?: number;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState({
    text: initial?.text ?? "",
    hint: initial?.hint ?? "",
    explanation: initial?.explanation ?? "",
    subtopicId: initial?.subtopicId ?? form.subtopics[0]?.id ?? "",
    difficulty: (initial?.difficulty ?? 2) as Level,
    expectedSec: initial?.expectedSec ?? 45,
  });
  const [rows, setRows] = useState<Option[]>(() =>
    (
      initial?.options ?? [
        { text: "", isCorrect: true, misconceptionId: null },
        { text: "", isCorrect: false, misconceptionId: null },
      ]
    ).map((o, key) => ({ ...o, key })),
  );
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const topicId = form.subtopics.find((s) => s.id === draft.subtopicId)?.topicId;
  const tags = form.misconceptions.filter((m) => m.topicId === topicId);
  const letter = (i: number) => String.fromCharCode(65 + i);
  const untagged = rows.flatMap((o, i) => (!o.isCorrect && !tags.some((t) => t.id === o.misconceptionId) ? [letter(i)] : []));
  const incomplete =
    !draft.text.trim() || !draft.hint.trim() || !draft.explanation.trim() || rows.some((o) => !o.text.trim());
  const words = [draft.text, ...rows.map((o) => o.text)].join(" ").split(/\s+/).filter(Boolean).length;

  const set = (patch: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setMessage(null);
  };
  const setRow = (key: number, patch: Partial<Option>) => {
    setRows((r) => r.map((o) => (o.key === key ? { ...o, ...patch } : o)));
    setMessage(null);
  };

  function save() {
    start(async () => {
      const result = await saveQuestion({
        ...draft,
        id: initial?.id,
        options: rows.map(({ text, isCorrect, misconceptionId }) => ({
          text,
          isCorrect,
          misconceptionId: isCorrect ? null : misconceptionId,
        })),
      });
      if (!result.ok) {
        setMessage({ ok: false, text: result.error.message });
        return;
      }
      setMessage({
        ok: true,
        text: initial?.id
          ? `Versi ${result.data.version} tersimpan. Jawaban lama tetap terikat ke versi sebelumnya.`
          : "Soal tersimpan.",
      });
      if (initial?.id) router.refresh();
      else router.push(`/author/questions/${result.data.id}`);
    });
  }

  return (
    <form
      aria-label="Formulir soal"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Textarea
        label="Teks soal"
        rows={2}
        value={draft.text}
        onChange={(e) => set({ text: e.target.value })}
        description={`${words} kata termasuk opsi`}
      />
      <Textarea label="Petunjuk" rows={2} value={draft.hint} onChange={(e) => set({ hint: e.target.value })} />
      <Textarea label="Pembahasan" rows={2} value={draft.explanation} onChange={(e) => set({ explanation: e.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Subtopik"
          value={draft.subtopicId}
          onValueChange={(v) => set({ subtopicId: v })}
          options={form.subtopics.map((s) => ({ value: s.id, label: `${s.topicName} · ${s.name}` }))}
        />
        <NumberField label="Waktu wajar (detik)" min={5} max={600} step={5} value={draft.expectedSec} onValueChange={(v) => set({ expectedSec: v })} />
      </div>
      <RadioGroup
        label="Kesulitan awal"
        value={String(draft.difficulty)}
        onValueChange={(v) => set({ difficulty: Number(v) as Level })}
        options={[
          { value: "1", label: "1 · mudah" },
          { value: "2", label: "2 · sedang" },
          { value: "3", label: "3 · sulit" },
        ]}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-[17px]">Opsi jawaban</legend>
        <p className="mb-2 text-[13px] text-text-secondary">
          Setiap opsi salah harus menunjuk satu kesalahan berpikir. Di sinilah diagnosis dimulai.
        </p>
        {rows.map((o, i) => (
          <div
            key={o.key}
            className={`flex flex-wrap items-end gap-3 rounded-2xl border p-3 ${o.isCorrect ? "border-success bg-success-soft" : "border-border bg-surface"}`}
          >
            <span className="w-6 pb-2 font-mono font-medium">{letter(i)}</span>
            <div className="min-w-40 flex-1">
              <Input label={`Teks opsi ${letter(i)}`} value={o.text} onChange={(e) => setRow(o.key, { text: e.target.value })} />
            </div>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="correct"
                checked={o.isCorrect}
                onChange={() => setRows((r) => r.map((x) => ({ ...x, isCorrect: x.key === o.key })))}
              />
              Kunci jawaban
            </label>
            {o.isCorrect ? null : (
              <div className="min-w-56 flex-1">
                <Select
                  label={`Kesalahan berpikir opsi ${letter(i)}`}
                  placeholder="Pilih kesalahan berpikir"
                  value={o.misconceptionId ?? ""}
                  onValueChange={(v) => setRow(o.key, { misconceptionId: v })}
                  options={tags.map((t) => ({ value: t.id, label: `${t.code} · ${t.label}` }))}
                />
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              aria-label={`Hapus opsi ${letter(i)}`}
              disabled={rows.length <= 2 || o.isCorrect}
              onClick={() => setRows((r) => r.filter((x) => x.key !== o.key))}
            >
              <Trash2 size={16} />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          disabled={rows.length >= 5}
          onClick={() =>
            setRows((r) => [...r, { key: Math.max(...r.map((x) => x.key)) + 1, text: "", isCorrect: false, misconceptionId: null }])
          }
        >
          Tambah opsi
        </Button>
      </fieldset>

      {untagged.length > 0 ? (
        <p role="alert" className="text-sm text-danger">
          Opsi {untagged.join(", ")} belum punya tag miskonsepsi. Soal tidak bisa disimpan tanpa tag.
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-4">
        <Button type="submit" loading={pending} disabled={untagged.length > 0 || incomplete}>
          {version ? `Simpan sebagai versi ${version + 1}` : "Simpan soal"}
        </Button>
        {initial?.id && status ? (
          <Select
            label="Ubah status"
            value={status}
            onValueChange={(v) =>
              start(async () => {
                const result = await setQuestionStatus(initial.id!, v as QuestionStatus);
                setMessage(result.ok ? { ok: true, text: `Status diubah menjadi ${v}.` } : { ok: false, text: result.error.message });
                if (result.ok) router.refresh();
              })
            }
            options={STATUSES.map((s) => ({ value: s, label: s }))}
          />
        ) : null}
      </div>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "" : "text-danger"}`}>
          {message.text}
        </p>
      ) : null}
    </form>
  );
}
