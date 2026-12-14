import { notFound } from "next/navigation";
import { FamilyEditor } from "@/features/mentor/components/FamilyEditor";
import { getFamilyDraft, getFamilyIndex } from "@/features/mentor/server/queries";
import { getSession } from "@/shared/auth";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const draft = await getFamilyDraft(studentId);
  if (!draft) notFound();
  const [index, session] = await Promise.all([getFamilyIndex(), getSession()]);
  return <FamilyEditor key={studentId} draft={draft} index={index} mentorName={session?.displayName ?? "mentor"} />;
}
