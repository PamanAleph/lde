import { notFound } from "next/navigation";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { FeedbackView } from "@/features/student/components/FeedbackView";
import { getSessionResult } from "@/features/student/server/queries";
import { LinkButton } from "@/shared/ui/LinkButton";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getSessionResult(id);
  if (result === null) notFound();
  if (result === "not_ended") {
    return (
      <EmptyState
        title="Sesi ini belum selesai"
        description="Umpan balik muncul setelah sesi berakhir. Kalau baru saja kamu akhiri, muat ulang sebentar lagi."
        action={<LinkButton href={`/student/session/${id}`}>Lanjutkan sesi</LinkButton>}
      />
    );
  }
  return <FeedbackView result={result} />;
}
