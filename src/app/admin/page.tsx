import { OverviewView } from "@/features/admin/components/OverviewView";
import { getAdminOverview } from "@/features/admin/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <OverviewView data={await getAdminOverview()} />;
}
