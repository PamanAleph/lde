"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { fmtNum } from "@/shared/ui/format";

export function ResetDemo() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);

  async function reset() {
    setMessage(null);
    const response = await fetch("/api/demo/reset", { method: "POST" });
    if (!response.ok) {
      setMessage(response.status === 403 ? "Reset hanya bisa dilakukan dalam mode demo." : "Reset gagal, coba lagi.");
      throw new Error("reset failed");
    }
    const { ms, seed } = (await response.json()) as { ms: number; seed: number };
    setMessage(
      `Database dikembalikan ke data seed --seed ${seed} dalam ${fmtNum(ms / 1000)} detik. Sesi tamu dari QR code dihapus.`,
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <ConfirmMorph
        label="Reset demo"
        prompt="Hapus semua perubahan?"
        confirmLabel="Reset"
        cancelLabel="Batal"
        pendingLabel="Mereset"
        doneLabel="Selesai direset"
        errorLabel="Reset gagal"
        retryLabel="Coba lagi"
        onConfirm={reset}
      />
      {message ? (
        <p role="status" className="max-w-sm text-right text-[13px]">
          {message}
        </p>
      ) : null}
    </div>
  );
}
