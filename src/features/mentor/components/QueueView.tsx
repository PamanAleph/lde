"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { KIND_LABEL, type SignalKind } from "@/shared/domain";
import type { FeedResponse, MentorQueue } from "../types";
import { KIND_CODE } from "./labels";
import { SignalCardItem } from "./SignalCardItem";

const POLL_MS = 3000;
const KINDS: SignalKind[] = ["D4", "D1", "D2", "D3", "D1_VERIFY", "WEAK"];
const clock = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function QueueView({ initial }: { initial: MentorQueue }) {
  const [queue, setQueue] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [newIds, setNewIds] = useState<string[]>([]);
  const [kind, setKind] = useState("all");
  const [topic, setTopic] = useState("all");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const since = useRef(initial.now);
  const busy = useRef(false);

  // A server refresh (after a decision) brings newer data through props.
  if (seen !== initial) {
    setSeen(initial);
    setQueue(initial);
  }

  const poll = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const response = await fetch(`/api/mentor/feed?since=${encodeURIComponent(since.current)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const feed = (await response.json()) as FeedResponse;
      since.current = feed.now;
      if (feed.changed && feed.queue) {
        setQueue(feed.queue);
        setNewIds((ids) => [...new Set([...ids, ...feed.newIds])]);
      }
      setUpdatedAt(clock.format(new Date()));
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [poll]);

  const topicName = queue.topics.find((t) => t.id === topic)?.name;
  const open = queue.cards.filter((c) => !c.decision);
  const decided = [...queue.decidedToday, ...queue.cards.filter((c) => c.decision)].filter(
    (c, i, all) => all.findIndex((o) => o.id === c.id) === i && !open.some((o) => o.id === c.id),
  );
  const shown = [...open, ...decided].filter(
    (c) => (kind === "all" || c.kind === kind) && (!topicName || c.topicId === topic),
  );
  const [a, b] = queue.compareIds;

  return (
    <div className="flex flex-wrap items-start gap-10">
      <section className="min-w-0 flex-[999_1_640px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl">Siapa perlu dibantu hari ini</h1>
            <p className="mt-1.5 text-[13px] text-text-secondary">
              Saran untuk mentor, tidak mengubah nilai. Diurutkan menurut prioritas: bobot topik × jarak dari 80 × keyakinan ×
              urgensi.
            </p>
          </div>
          <p className="text-[13px] text-text-secondary" role="status">
            <span className="font-mono">{shown.length}</span> kartu
            {offline ? " · pembaruan terputus, mencoba lagi" : updatedAt ? ` · diperbarui ${updatedAt}` : ""}
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <SegmentedControl
            label="Filter jenis sinyal"
            value={kind}
            onValueChange={setKind}
            options={[
              { value: "all", label: "Semua" },
              ...KINDS.map((k) => ({
                value: k,
                label: KIND_CODE[k].startsWith("D") ? `${KIND_CODE[k]} ${KIND_LABEL[k]}` : KIND_LABEL[k],
              })),
            ]}
          />
          <Select
            label="Topik"
            value={topic}
            onValueChange={setTopic}
            options={[{ value: "all", label: "Semua topik" }, ...queue.topics.map((t) => ({ value: t.id, label: t.name }))]}
          />
        </div>

        <div className="mt-5 flex flex-col gap-4">
          {shown.length === 0 ? (
            <EmptyState
              title="Tidak ada kartu"
              description={
                queue.cards.length + decided.length === 0
                  ? "Belum ada sinyal. Kartu baru muncul di sini setelah siswa menyelesaikan sesi."
                  : "Tidak ada kartu yang cocok dengan filter ini."
              }
            />
          ) : (
            shown.map((card) => (
              <SignalCardItem key={card.id} card={card} isNew={newIds.includes(card.id)} onChanged={() => void poll()} />
            ))
          )}
        </div>
      </section>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <section className="rounded-[var(--radius-surface)] bg-foreground p-6 text-white">
          <h2 className="text-base">Keputusanmu hari ini</h2>
          <p className="mt-1.5 font-mono text-3xl">
            {decided.length}
            <span className="text-base text-white/75"> / {open.length + decided.length} kartu</span>
          </p>
          <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-lime" style={{ width: `${(decided.length / Math.max(1, open.length + decided.length)) * 100}%` }} />
          </div>
          <p className="mt-3 text-[13px] text-white/75">
            Batas: {queue.dailyCap} saran per mentor per hari, maksimal 3 per siswa. Keputusanmu dipakai manajemen untuk mengukur
            ketepatan label.
          </p>
        </section>
        <div>
          <h2 className="text-base">Belum cukup data</h2>
          <p className="mt-1 text-[13px] text-text-secondary">Tidak dijadikan kartu sampai ada minimal 5 jawaban efektif.</p>
          <ul className="mt-2.5 text-sm">
            {queue.insufficient.length === 0 ? <li className="text-text-secondary">Tidak ada.</li> : null}
            {queue.insufficient.map((s) => (
              <li key={`${s.studentId}-${s.topicName}`} className="flex justify-between gap-3 border-t border-border py-2">
                <Link className="text-accent" href={`/mentor/students/${s.studentId}`}>
                  {s.name}
                </Link>
                <span className="text-right text-[13px] text-text-secondary">
                  {s.topicName} · {s.answers} jawaban
                </span>
              </li>
            ))}
          </ul>
        </div>
        {queue.noSignalNotes.length > 0 ? (
          <div>
            <h2 className="text-base">Tidak ada sinyal, tapi menarik</h2>
            {queue.noSignalNotes.map((n) => (
              <p key={n.studentId} className="mt-1.5 text-sm">
                <Link className="text-accent underline" href={`/mentor/students/${n.studentId}`}>
                  {n.name}
                </Link>{" "}
                {n.text}
              </p>
            ))}
          </div>
        ) : null}
        {a && b ? (
          <Link className="text-sm text-accent" href={`/mentor/students/${a}?compare=${b}`}>
            Bandingkan dua jejak dengan centang hijau yang sama
          </Link>
        ) : null}
      </aside>
    </div>
  );
}
