import { MyDataView } from "@/features/student/components/MyDataView";
import { getMyData } from "@/features/student/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <MyDataView data={await getMyData()} />;
}
