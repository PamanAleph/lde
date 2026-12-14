import { RoleNav } from "@/shared/ui/RoleNav";

export default function AuthorLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RoleNav
        role="Penyusun soal"
        items={[
          { href: "/author", label: "Bank soal", match: ["/author/questions"] },
          { href: "/author/exams", label: "Paket ujian" },
        ]}
      />
      <main className="mx-auto max-w-[1320px] px-4 pt-10 pb-20 sm:px-8">{children}</main>
    </>
  );
}
