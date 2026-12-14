import { RoleNav } from "@/shared/ui/RoleNav";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RoleNav
        role="Manajemen"
        items={[
          { href: "/admin", label: "Gambaran program" },
          { href: "/admin/rules", label: "Versi aturan" },
        ]}
      />
      <main className="mx-auto max-w-[1320px] px-4 pt-10 pb-20 sm:px-8">{children}</main>
    </>
  );
}
