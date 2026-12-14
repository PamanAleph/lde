import { notFound, redirect } from "next/navigation";
import { SessionScreen } from "@/features/student/components/SessionScreen";
import { getSessionView } from "@/features/student/server/queries";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = await getSessionView(id);
  if (!view) notFound();
  if (view.endedAt) redirect(`/student/sessions/${id}`);
  return <SessionScreen key={view.sessionId} view={view} />;
}
