import { QueueView } from "@/features/mentor/components/QueueView";
import { getMentorQueue } from "@/features/mentor/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <QueueView initial={await getMentorQueue()} />;
}
