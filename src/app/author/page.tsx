import { BankView } from "@/features/author/components/BankView";
import { getQuestionBank } from "@/features/author/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <BankView bank={await getQuestionBank()} />;
}
