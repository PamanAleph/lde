import { RoleNav } from "@/shared/ui/RoleNav";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RoleNav
        role="Siswa"
        items={[
          { href: "/student", label: "Beranda" },
          { href: "/student/sessions", label: "Sesi terakhir" },
          { href: "/student/me/data", label: "Data saya" },
        ]}
      />
      <main className="mx-auto max-w-[1200px] px-4 pt-10 pb-20 sm:px-8">{children}</main>
    </>
  );
}
