import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { LinkButton } from "@/shared/ui/LinkButton";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <EmptyState
        title="Tidak ditemukan"
        description="Halaman ini tidak ada, atau kamu tidak punya akses ke datanya."
        action={<LinkButton href="/demo">Pilih peran</LinkButton>}
      />
    </main>
  );
}
