import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { QuestionForm } from "@/features/author/components/QuestionForm";
import { QuestionStats } from "@/features/author/components/QuestionStats";
import { StatusBadge } from "@/features/author/components/StatusBadge";
import { getQuestion, getQuestionFormOptions } from "@/features/author/server/queries";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, options] = await Promise.all([getQuestion(id), getQuestionFormOptions()]);
  if (!detail) notFound();
  const { row } = detail;
  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="min-w-0 flex-[999_1_560px]">
        <Breadcrumb items={[{ label: "Bank soal", href: "/author" }, { label: row.id }]} />
        <p className="mt-2 flex items-center gap-2 text-[13px] text-text-secondary">
          versi {row.version} <StatusBadge status={row.status} />
        </p>
        <h1 className="mt-1.5 mb-6 text-3xl">Soal {row.subtopicName.toLowerCase()}</h1>
        <QuestionForm key={row.version} initial={detail.input} options={options} status={row.status} version={row.version} />
      </div>
      <aside className="min-w-0 flex-[1_1_380px]">
        <QuestionStats detail={detail} />
      </aside>
    </div>
  );
}
