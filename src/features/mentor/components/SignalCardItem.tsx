"use client";

import Link from "next/link";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfidenceTag } from "@/shared/ui/ConfidenceTag";
import { fmtNum } from "@/shared/ui/format";
import type { SignalCard } from "../types";
import { KindChip, VERDICT_ACTION, VERDICT_LABEL } from "./labels";
import { useReview } from "./useReview";

export function SignalCardItem({ card, isNew, onChanged }: { card: SignalCard; isNew: boolean; onChanged: () => void }) {
  const review = useReview(card.id, onChanged);
  const rows = [
    ["Temuan", card.finding],
    ["Bukti", card.evidence],
    ["Tindakan", card.action],
    ["Cara cek", card.howToCheck],
  ];
  return (
    <article
      data-testid="signal-card"
      data-student={card.studentId}
      className={`rounded-[var(--radius-surface)] border bg-surface ${card.decision ? "border-border opacity-75" : "border-border shadow-[var(--shadow-raised)]"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 pt-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <KindChip kind={card.kind} />
          {isNew ? (
            <Badge tone="info" pill>
              {card.isGuest ? "Baru dari sesi tamu" : "Baru"}
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-4">
          <ConfidenceTag confidence={card.confidence} />
          <span className="text-[13px] text-text-secondary">
            Prioritas <span className="font-mono text-foreground">{fmtNum(card.priority)}</span>
          </span>
        </div>
      </div>
      <h2 className="px-6 pt-2.5 text-xl">
        {card.studentName} · {card.topicName}
      </h2>
      <dl className="mt-3 grid grid-cols-[84px_minmax(0,1fr)] gap-x-4 gap-y-2 px-6 text-sm">
        {rows.map(([term, value], i) => (
          <div key={term} className="contents">
            <dt className="text-[13px] text-text-secondary">{term}</dt>
            <dd className={i === 0 ? "font-medium" : undefined}>{value}</dd>
          </div>
        ))}
      </dl>
      {card.response ? (
        <p className="mx-6 mt-3.5 rounded-2xl bg-surface-muted px-3.5 py-2.5 text-sm">
          <span className="text-[13px] text-text-secondary">Tanggapan siswa:</span> &quot;{card.response.text}&quot;
        </p>
      ) : null}
      {review.error ? (
        <p role="alert" className="px-6 pt-2 text-[13px] text-danger">
          {review.error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-3.5">
        {card.decision ? (
          <p className="text-sm">
            <span className="font-medium">{VERDICT_LABEL[card.decision.verdict]}</span>{" "}
            <Button variant="ghost" size="sm" onClick={review.undo} loading={review.pending}>
              Batalkan
            </Button>
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {VERDICT_ACTION.map((v, i) => (
              <Button
                key={v.value}
                size="sm"
                variant={i === 0 ? "primary" : "secondary"}
                disabled={review.pending}
                onClick={() => review.decide(v.value)}
              >
                {v.label}
              </Button>
            ))}
          </div>
        )}
        <div className="flex gap-4 text-sm text-accent">
          <Link className="inline-flex min-h-10 items-center" href={`/mentor/students/${card.studentId}`}>
            Lihat jejak
          </Link>
          <Link className="inline-flex min-h-10 items-center" href={`/mentor/signals/${card.id}`}>
            Kenapa?
          </Link>
        </div>
      </div>
    </article>
  );
}
