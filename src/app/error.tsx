"use client";

import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <EmptyState
        title="Halaman gagal dimuat"
        description="Terjadi kesalahan saat mengambil data. Coba lagi, atau kembali ke halaman pilih peran."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={reset}>Coba lagi</Button>
            <Button variant="secondary" onClick={() => window.location.assign("/demo")}>
              Pilih peran
            </Button>
          </div>
        }
      />
    </main>
  );
}
