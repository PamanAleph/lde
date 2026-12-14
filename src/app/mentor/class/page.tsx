import { ClassHeatmap } from "@/features/mentor/components/ClassHeatmap";
import { getClassMap } from "@/features/mentor/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <ClassHeatmap map={await getClassMap()} />;
}
