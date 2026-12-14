import { RulesEditor } from "@/features/admin/components/RulesEditor";
import { getRuleVersions } from "@/features/admin/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <RulesEditor versions={await getRuleVersions()} />;
}
