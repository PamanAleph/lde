"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { CodeBlock } from "@/components/arc/code-block/code-block";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { Slider } from "@/components/arc/slider/slider";
import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import { Textarea } from "@/components/arc/textarea/textarea";
import { ruleConfigSchema, type RuleConfig } from "@/shared/config";
import { fmtDayTime, fmtNum } from "@/shared/ui/format";
import { Panel } from "@/shared/ui/Panel";
import { createRuleVersion, previewRuleVersion, recomputeNow } from "../actions";
import type { RulePreview, RuleVersionRow } from "../types";
import { kindName } from "./labels";

type Knob = {
  label: string;
  help: string;
  min: number;
  max: number;
  step: number;
  get: (c: RuleConfig) => number;
  set: (c: RuleConfig, v: number) => RuleConfig;
};

const KNOBS: Knob[] = [
  {
    label: "D1 batas rasio waktu",
    help: "Jawaban di bawah rasio ini dihitung kandidat menebak",
    min: 0.1,
    max: 0.8,
    step: 0.05,
    get: (c) => c.d1.ratioMax,
    set: (c, v) => ({ ...c, d1: { ...c.d1, ratioMax: v } }),
  },
  {
    label: "D1 jumlah kandidat minimum",
    help: "Kandidat cepat dalam satu sesi sebelum diperiksa buktinya",
    min: 1,
    max: 6,
    step: 1,
    get: (c) => c.d1.minCandidates,
    set: (c, v) => ({ ...c, d1: { ...c.d1, minCandidates: v } }),
  },
  {
    label: "D3 batas rasio waktu",
    help: "Di atas ini dan akurat dihitung paham tapi lambat",
    min: 1.1,
    max: 2.5,
    step: 0.1,
    get: (c) => c.d3.ratioMin,
    set: (c, v) => ({ ...c, d3: { ...c.d3, ratioMin: v } }),
  },
  {
    label: "D4 ulangan tag minimum",
    help: "Berapa kali tag yang sama dipilih sebelum disebut miskonsepsi dominan",
    min: 2,
    max: 8,
    step: 1,
    get: (c) => c.d4.minRepeats,
    set: (c, v) => ({ ...c, d4: { ...c.d4, minRepeats: v } }),
  },
];

const stringify = (c: RuleConfig) => JSON.stringify(c, null, 2);

function parse(text: string): { config: RuleConfig } | { error: string } {
  try {
    const result = ruleConfigSchema.safeParse(JSON.parse(text));
    if (result.success) return { config: result.data };
    const issue = result.error.issues[0]!;
    return { error: `${issue.path.join(".")}: ${issue.message}` };
  } catch {
    return { error: "JSON tidak valid" };
  }
}

export function RulesEditor({ versions }: { versions: RuleVersionRow[] }) {
  const router = useRouter();
  const active = versions.find((v) => v.active) ?? versions[0];
  const [text, setText] = useState(active ? stringify(active.config) : "");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<{ for: string; rows: RulePreview["rows"] | null; error: string | null } | null>(null);
  const [saved, setSaved] = useState<{ id: string; label: string; for: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const parsed = parse(text);
  const valid = "config" in parsed;
  const key = valid ? JSON.stringify(parsed.config) : null;

  // Preview runs the engine in memory, debounced; a stale answer is dropped by the cleanup.
  useEffect(() => {
    if (key === null) return;
    let live = true;
    const timer = window.setTimeout(async () => {
      try {
        const result = await previewRuleVersion(JSON.parse(key) as RuleConfig);
        if (live) {
          setPreview(
            result.ok ? { for: key, rows: result.data.rows, error: null } : { for: key, rows: null, error: result.error.message },
          );
        }
      } catch {
        if (live) setPreview({ for: key, rows: null, error: "Pratinjau gagal dihitung" });
      }
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [key]);

  if (!active) return <EmptyState title="Belum ada versi aturan" description="Jalankan seed untuk membuat versi pertama." />;

  const stale = preview?.for !== key;
  const rows = preview?.rows ?? [];
  const totals = rows.reduce((t, r) => ({ current: t.current + r.current, draft: t.draft + r.draft }), { current: 0, draft: 0 });
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  const unsaved = valid && key !== JSON.stringify(active.config) && saved?.for !== key;

  const recompute = async (id: string, label: string) => {
    const result = await recomputeNow(id);
    if (!result.ok) {
      setMessage({ ok: false, text: result.error.message });
      throw new Error(result.error.message);
    }
    setMessage({
      ok: true,
      text: `${label} aktif. ${result.data.sessions} sesi dihitung ulang dari log event dalam ${fmtNum(result.data.ms / 1000)} detik, menghasilkan ${result.data.signals} sinyal.`,
    });
    setSaved(null);
    router.refresh();
  };

  const recomputeButton = (id: string, label: string) => (
    <ConfirmMorph
      label="Hitung ulang"
      prompt={`Aktifkan ${label}?`}
      confirmLabel="Ya, hitung"
      cancelLabel="Batal"
      pendingLabel="Menghitung"
      doneLabel="Selesai"
      errorLabel="Gagal"
      retryLabel="Coba lagi"
      tone="neutral"
      onConfirm={() => recompute(id, label)}
    />
  );

  return (
    <>
      <h1 className="text-4xl">Versi aturan</h1>
      <p className="mt-1.5 max-w-3xl text-[13px] text-text-secondary">
        Semua ambang dan bobot adalah titik awal yang dikalibrasi. Geser satu ambang dan lihat berapa sinyal muncul atau hilang
        sebelum menyimpan. Keputusan mentor tidak ikut terhapus saat dihitung ulang.
      </p>
      {message ? (
        <p role={message.ok ? "status" : "alert"} className={`mt-4 rounded-2xl bg-surface-muted p-3 ${message.ok ? "" : "text-danger"}`}>
          {message.text}
        </p>
      ) : null}

      <div className="mt-7 flex flex-wrap items-start gap-8">
        <aside aria-label="Daftar versi" className="min-w-0 flex-[1_1_200px]">
          <h2 className="text-base">Riwayat</h2>
          <ol className="mt-2 flex flex-col gap-3">
            {versions.map((v) => (
              <li key={v.id} className="rounded-2xl border border-border p-3">
                <p className="flex items-center gap-2 font-medium">
                  {v.label}
                  {v.active ? (
                    <Badge tone="success" pill size="sm">
                      aktif
                    </Badge>
                  ) : null}
                </p>
                <p className="text-[13px] text-text-secondary">{fmtDayTime(v.createdAt)}</p>
                <p className="mt-1 text-sm">{v.note}</p>
                {v.signalCounts ? (
                  <p className="mt-1 text-[13px] text-text-secondary">
                    {Object.values(v.signalCounts).reduce((a, b) => a + b, 0)} sinyal
                  </p>
                ) : null}
                {!v.active ? <div className="mt-2">{recomputeButton(v.id, v.label)}</div> : null}
              </li>
            ))}
          </ol>
        </aside>

        <section aria-label="Editor konfigurasi" className="min-w-0 flex-[2_1_340px]">
          <h2 className="text-[17px]">Draf versi baru, berdasar {active.label}</h2>
          <div className="mt-4 flex flex-col gap-6">
            {KNOBS.map((k) => (
              <div key={k.label}>
                <Slider
                  label={k.label}
                  min={k.min}
                  max={k.max}
                  step={k.step}
                  disabled={!valid}
                  value={valid ? k.get(parsed.config) : k.get(active.config)}
                  onValueChange={(v) => {
                    if (valid) setText(stringify(k.set(parsed.config, Math.round(v * 100) / 100)));
                  }}
                />
                <p className="text-[13px] text-text-secondary">
                  {k.help} ({active.label}: {fmtNum(k.get(active.config), k.step < 1 ? 2 : 0)})
                </p>
              </div>
            ))}
            <details>
              <summary className="min-h-8 cursor-pointer text-sm">Ubah nilai lain sebagai JSON</summary>
              <div className="mt-2">
                <Textarea
                  label="Konfigurasi (JSON)"
                  rows={14}
                  spellCheck={false}
                  className="font-mono"
                  value={text}
                  error={valid ? undefined : parsed.error}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
            </details>
            <Input
              label="Catatan perubahan"
              placeholder="Alasan perubahan, misalnya: D1 terlalu sering salah label"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                loading={pending}
                disabled={!unsaved || note.trim() === ""}
                onClick={() =>
                  start(async () => {
                    if (!valid) return;
                    const result = await createRuleVersion(parsed.config, note.trim());
                    if (result.ok) {
                      setSaved({ ...result.data, for: key! });
                      setMessage({ ok: true, text: `${result.data.label} tersimpan. Tekan Hitung ulang untuk mengaktifkannya.` });
                      router.refresh();
                    } else setMessage({ ok: false, text: result.error.message });
                  })
                }
              >
                Simpan versi baru
              </Button>
              {saved ? recomputeButton(saved.id, saved.label) : null}
              <Button
                variant="ghost"
                onClick={() => {
                  setText(stringify(active.config));
                  setSaved(null);
                }}
              >
                Kembali ke {active.label}
              </Button>
            </div>
          </div>
        </section>

        <section aria-label="Pratinjau" className="flex min-w-0 flex-[3_1_480px] flex-col gap-4">
          <Panel>
            <h2 className="text-[17px]">Berapa sinyal berubah?</h2>
            <p className="mt-0.5 text-[13px] text-text-secondary">Engine dijalankan di memori pada data tersimpan, tanpa menyimpan.</p>
            <p role="status" className="mt-2 text-[13px] text-text-secondary" data-testid="preview-status">
              {!valid ? "Perbaiki konfigurasi dulu" : stale ? "Menghitung pratinjau" : (preview?.error ?? "Pratinjau terbaru")}
            </p>
            {rows.length > 0 ? (
              <div className={`mt-2 overflow-x-auto ${stale ? "opacity-60" : ""}`}>
                <SortableDataTable
                  caption="Perubahan jumlah sinyal"
                  rows={rows}
                  rowKey="kind"
                  itemName={{ one: "deteksi", other: "deteksi" }}
                  columns={[
                    { key: "kind", label: "Deteksi", render: (_, r) => kindName(r.kind) },
                    { key: "current", label: active.label, numeric: true },
                    { key: "draft", label: "Draf", numeric: true },
                    { key: "delta", label: "Selisih", numeric: true, render: (_, r) => signed(r.delta) },
                  ]}
                />
                <p className="mt-2 flex justify-between text-sm font-medium">
                  <span>Total</span>
                  <span className="font-mono">
                    {totals.current} → {totals.draft} ({signed(totals.draft - totals.current)})
                  </span>
                </p>
              </div>
            ) : null}
          </Panel>
          <CodeBlock filename="rule_versions.config (draf)" language="json" code={text} maxLines={14} />
        </section>
      </div>
    </>
  );
}
