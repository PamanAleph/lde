import { GroupsView } from "@/features/mentor/components/GroupsView";
import { getGroups } from "@/features/mentor/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <GroupsView groups={await getGroups()} />;
}
