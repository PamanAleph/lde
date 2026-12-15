import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { MarkReadButton } from "@/features/family/components/MarkReadButton";
import { getFamilySummary } from "@/features/family/server/queries";
import { FamilySummaryCard } from "@/shared/ui/FamilySummaryCard";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const summary = await getFamilySummary(token);
  return (
    <main className="mx-auto bg-background flex min-h-screen max-w-[430px] flex-col px-5 pt-6 pb-16">
      {summary ? (
        <>
          <FamilySummaryCard
            headingLevel={1}
            childName={summary.childName}
            mentorName={summary.mentorName}
            weekOf={summary.weekOf}
            text={summary.text}
            expiresAt={summary.expiresAt}
          />
          <div className="mt-auto pt-6">
            <MarkReadButton token={token} read={summary.readAt !== null} />
          </div>
        </>
      ) : (
        <EmptyState
          title="Tautan tidak tersedia"
          description="Tautan ini tidak dikenal atau sudah kedaluwarsa. Minta tautan baru kepada mentor."
        />
      )}
    </main>
  );
}
