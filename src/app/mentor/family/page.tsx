import { redirect } from "next/navigation";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { getFamilyIndex } from "@/features/mentor/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [first] = await getFamilyIndex();
  if (first) redirect(`/mentor/family/${first.studentId}`);
  return <EmptyState title="Belum ada siswa" description="Ringkasan keluarga muncul setelah ada siswa di kelasmu." />;
}
