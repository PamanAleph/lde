import { redirect } from "next/navigation";
import { getStudentHome } from "@/features/student/server/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { lastSessionId } = await getStudentHome();
  redirect(lastSessionId ? `/student/sessions/${lastSessionId}` : "/student");
}
