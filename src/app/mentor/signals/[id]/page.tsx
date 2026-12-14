import { notFound } from "next/navigation";
import { SignalDetailView } from "@/features/mentor/components/SignalDetailView";
import { getSignalDetail } from "@/features/mentor/server/queries";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getSignalDetail(decodeURIComponent(id));
  if (!detail) notFound();
  return <SignalDetailView detail={detail} />;
}
