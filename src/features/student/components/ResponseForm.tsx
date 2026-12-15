"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/arc/button/button";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { Textarea } from "@/components/arc/textarea/textarea";
import { respondToFlag } from "../actions";
import type { ResponseReason } from "../types";

const REASONS: { value: ResponseReason; label: string }[] = [
  { value: "tidak_menebak", label: "Saya tidak menebak, saya memang bingung caranya" },
  { value: "salah_klik", label: "Saya salah klik" },
  { value: "label_tidak_tepat", label: "Label ini tidak tepat" },
  { value: "lainnya", label: "Lainnya" },
];

export function ResponseForm({ flagId }: { flagId: string }) {
  const router = useRouter();
  const [reason, setReason] = useState<ResponseReason>("label_tidak_tepat");
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (sent) {
    return (
      <div role="status" className="mt-4 rounded-2xl bg-surface-muted p-4">
        <p className="font-medium">Tanggapan terkirim</p>
        <p className="mt-1 text-sm">Mentormu akan melihatnya di kartu sinyal ini sebelum memutuskan apa pun.</p>
      </div>
    );
  }

  return (
    <form
      className="mt-4 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        // The mentor card shows the text, so an empty note sends the chosen reason.
        const body = text.trim() || REASONS.find((r) => r.value === reason)!.label;
        start(async () => {
          const result = await respondToFlag(flagId, body, reason);
          if (result.ok) {
            setSent(true);
            router.refresh();
          } else setError(result.error.message);
        });
      }}
    >
      <RadioGroup label="Menurutmu?" options={REASONS} value={reason} onValueChange={(v) => setReason(v as ResponseReason)} />
      <Textarea label="Ceritakan sedikit (opsional)" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      {error ? (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" loading={pending} className="self-start">
        Kirim ke mentor
      </Button>
    </form>
  );
}
