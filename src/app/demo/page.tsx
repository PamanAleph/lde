import { RolePicker } from "@/features/demo/components/RolePicker";
import { getDemoState } from "@/features/demo/server/queries";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [state, { denied }] = await Promise.all([getDemoState(), searchParams]);
  return <RolePicker state={state} denied={denied === "1"} />;
}
