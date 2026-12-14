import { notFound } from "next/navigation";
import { CompareView, StudentDetailView } from "@/features/mentor/components/StudentDetailView";
import { getStudentDetail } from "@/features/mentor/server/queries";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ compare?: string }>;
}) {
  const [{ id }, { compare }] = await Promise.all([params, searchParams]);
  const student = await getStudentDetail(id);
  if (!student) notFound();
  if (compare) {
    const other = await getStudentDetail(compare);
    if (!other) notFound();
    return <CompareView students={[student, other]} />;
  }
  return <StudentDetailView key={id} student={student} />;
}
