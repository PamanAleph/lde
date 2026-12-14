import { getSession } from "@/shared/auth";
import { RoleNav } from "@/shared/ui/RoleNav";

export const dynamic = "force-dynamic";

export default async function MentorLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <>
      <RoleNav
        role="Mentor"
        who={session?.displayName}
        items={[
          { href: "/mentor", label: "Perlu perhatian", match: ["/mentor/signals"] },
          { href: "/mentor/class", label: "Peta kelas", match: ["/mentor/students"] },
          { href: "/mentor/groups", label: "Kelompok remedial" },
          { href: "/mentor/family", label: "Ringkasan keluarga" },
        ]}
      />
      <main className="mx-auto max-w-[1320px] px-4 pt-10 pb-20 sm:px-8">{children}</main>
    </>
  );
}
