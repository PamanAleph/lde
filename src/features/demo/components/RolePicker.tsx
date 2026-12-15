import Link from "next/link";
import { Alert } from "@/components/arc/alert/alert";
import { pickRole } from "@/shared/auth/actions";
import type { Role } from "@/shared/domain";
import { JumpToStep } from "@/shared/ui/JumpToStep";
import { Panel } from "@/shared/ui/Panel";
import type { DemoState } from "../types";
import { ResetDemo } from "./ResetDemo";

const ROLES: { role: Role; path: string; who: string; name: string; question: string; sees: string }[] = [
  {
    role: "student",
    path: "/student",
    who: "Siswa · Raka (rekaan)",
    name: "Siswa",
    question: "Apa yang harus saya latih berikutnya, dan mengapa?",
    sees: "Peta topik pribadi, umpan balik sesi, data tentang diri sendiri",
  },
  {
    role: "mentor",
    path: "/mentor",
    who: "Mentor · kelas demo",
    name: "Mentor",
    question: "Siapa yang perlu dibantu hari ini, di topik apa, dengan cara apa?",
    sees: "Kartu sinyal, peta kelas, jejak jawaban, ringkasan keluarga",
  },
  {
    role: "author",
    path: "/author",
    who: "Penyusun soal · bank soal matematika",
    name: "Penyusun soal",
    question: "Apakah soal saya mengukur yang ingin saya ukur?",
    sees: "Bank soal, paket ujian, statistik soal, temuan D5",
  },
  {
    role: "admin",
    path: "/admin",
    who: "Manajemen · data agregat saja",
    name: "Manajemen",
    question: "Topik dan soal mana yang bermasalah?",
    sees: "Topik sulit, kesehatan bank soal, kesepakatan mentor, versi aturan",
  },
];

export function RolePicker({ state, denied }: { state: DemoState; denied: boolean }) {
  return (
    <>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-[10px] bg-accent">
              <span className="size-2.5 rounded-full bg-[var(--lime)]" />
            </span>
            LDE
          </Link>
          {state.demoMode ? <ResetDemo /> : null}
        </div>
      </header>
      <main className="mx-auto flex max-w-[1320px] flex-wrap items-start gap-10 px-4 pt-10 pb-20 sm:px-8">
        <section className="min-w-0 flex-[999_1_640px]">
          {denied ? (
            <div className="mb-5">
              <Alert tone="warning" title="Halaman itu untuk peran lain">
                Pilih peran dulu untuk membukanya.
              </Alert>
            </div>
          ) : null}
          <h1 className="text-4xl sm:text-5xl">Masuk sebagai siapa?</h1>
          <p className="mt-3 text-lg text-text-secondary">Akun rekaan, tanpa kata sandi. Setiap peran hanya melihat yang memang haknya.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {ROLES.map((r) => (
              <form key={r.role} action={pickRole.bind(null, r.role, r.path)} className="flex">
                <button
                  type="submit"
                  aria-label={`Masuk sebagai ${r.name}`}
                  className="flex w-full cursor-pointer flex-col items-start gap-2 rounded-[var(--radius-surface)] border border-border bg-surface p-7 text-left transition-colors hover:border-accent hover:bg-surface-muted"
                >
                  <span className="rounded-full bg-surface-muted px-3 py-1 text-[12px] font-bold text-accent-strong">{r.who}</span>
                  <span className="text-2xl font-extrabold tracking-tight">{r.name}</span>
                  <span className="text-text-secondary">&quot;{r.question}&quot;</span>
                  <span className="mt-auto text-[13px] text-text-secondary">{r.sees}</span>
                </button>
              </form>
            ))}
          </div>
          <Panel className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">Keluarga tidak login</p>
              <p className="mt-0.5 text-[13px] text-text-secondary">
                Mereka hanya menerima ringkasan yang sudah disetujui mentor, lewat tautan berbatas waktu.
              </p>
            </div>
            <form action={pickRole.bind(null, "mentor", "/mentor/family")}>
              <button type="submit" className="min-h-10 cursor-pointer px-3 text-sm text-accent underline">
                Buat contoh ringkasan
              </button>
            </form>
          </Panel>
        </section>
        <aside className="min-w-0 flex-[1_1_320px]">
          <h2 className="text-lg">Lompat ke langkah</h2>
          <p className="mt-1 mb-3 text-[13px] text-text-secondary">Pindah peran tanpa login ulang.</p>
          <JumpToStep variant="list" />
          <Panel className="mt-6">
            <p className="font-medium">Keadaan data</p>
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt className="text-text-secondary">Seed</dt>
              <dd className="font-mono">{state.seed}</dd>
              <dt className="text-text-secondary">Siswa seed</dt>
              <dd className="font-mono">{state.students}</dd>
              <dt className="text-text-secondary">Sesi tamu hari ini</dt>
              <dd className="font-mono">{state.guestSessionsToday}</dd>
              <dt className="text-text-secondary">Versi aturan aktif</dt>
              <dd className="font-mono">{state.ruleLabel}</dd>
            </dl>
          </Panel>
        </aside>
      </main>
    </>
  );
}
