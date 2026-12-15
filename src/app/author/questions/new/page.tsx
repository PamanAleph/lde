import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { QuestionForm } from "@/features/author/components/QuestionForm";
import { getQuestionFormOptions } from "@/features/author/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  const options = await getQuestionFormOptions();
  return (
    <div className="max-w-3xl">
      <Breadcrumb items={[{ label: "Bank soal", href: "/author" }, { label: "Soal baru" }]} />
      <h1 className="mt-2 mb-6 text-4xl">Tulis soal baru</h1>
      <QuestionForm options={options} />
    </div>
  );
}
