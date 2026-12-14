"use client";

import { useState } from "react";
import { Button } from "@/components/arc/button/button";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { Textarea } from "@/components/arc/textarea/textarea";
import type { Verdict } from "@/shared/domain";
import type { SignalCard } from "../types";
import { VERDICT_ACTION, VERDICT_LABEL } from "./labels";
import { useReview } from "./useReview";

export function DecisionForm({ card }: { card: SignalCard }) {
  const review = useReview(card.id);
  const [verdict, setVerdict] = useState<Verdict>("agree");
  const [note, setNote] = useState("");

  return (
    <section className="mt-8">
      <h2 className="text-[17px]">Keputusanmu</h2>
      {card.decision ? (
        <div role="status" className="mt-2.5">
          <p>
            Tersimpan: <strong>{VERDICT_LABEL[card.decision.verdict]}</strong>
            {card.decision.note ? `, "${card.decision.note}"` : ""}. Keputusan ini tidak ikut terhapus saat aturan dihitung ulang.
          </p>
          <Button className="mt-2" variant="secondary" size="sm" onClick={review.undo} loading={review.pending}>
            Batalkan
          </Button>
        </div>
      ) : (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            review.decide(verdict, note.trim() || undefined);
          }}
        >
          <RadioGroup label="Pilih satu" options={VERDICT_ACTION} value={verdict} onValueChange={(v) => setVerdict(v as Verdict)} />
          <Textarea
            label="Catatan (opsional)"
            rows={2}
            maxLength={500}
            placeholder="Misalnya: sudah dibahas di kelas tambahan Kamis"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" className="self-start" loading={review.pending}>
            Simpan keputusan
          </Button>
        </form>
      )}
      {review.error ? (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {review.error}
        </p>
      ) : null}
    </section>
  );
}
