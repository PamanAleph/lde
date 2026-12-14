import { HomeView } from "@/features/student/components/HomeView";
import { getStudentHome } from "@/features/student/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <HomeView home={await getStudentHome()} />;
}
