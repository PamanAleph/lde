import { ExamBuilderView } from "@/features/author/components/ExamBuilderView";
import { getExamBuilder } from "@/features/author/server/queries";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ exam?: string }> }) {
  const builder = await getExamBuilder((await searchParams).exam);
  return <ExamBuilderView key={builder.examId} builder={builder} />;
}
