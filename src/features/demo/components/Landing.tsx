import { Check } from "lucide-react";
import Link from "next/link";
import { LinkButton } from "@/shared/ui/LinkButton";
import { LogoMark } from "@/shared/ui/Logo";
import { DEMO_STEPS } from "@/shared/ui/steps";

const MESSAGES = [
  ["Nilai saja tidak cukup", "Centang hijau yang sama bisa menyimpan cerita yang berbeda."],
  ["Sinyal, bukan vonis", "Setiap sinyal datang dengan bukti dan cara mengecek."],
  ["Mentor yang memutuskan", "Keputusan mentor membuat aturan makin tepat dari waktu ke waktu."],
  ["Hanya event latihan", "Tidak ada kamera, mikrofon, atau rekaman layar."],
];

const EVENTS = [
  "session_start",
  "session_end",
  "question_shown",
  "option_selected",
  "answer_submitted",
  "question_skipped",
  "question_revisited",
  "help_opened",
  "focus_lost",
  "focus_regained",
];

const HOW = [
  "Diagram centang hijau, lalu Mulai demo.",
  "Opsi salah bertag miskonsepsi; paket 10 soal.",
  "Panel Event log terbuka, event mengalir langsung.",
  "Tiga kalimat dan peta topik. Tanpa peringkat.",
  "Kartu sinyal, Lihat jejak, lalu setuju atau label salah.",
  "Sunting, setujui, pratinjau versi orang tua.",
  "Ubah satu ambang, Hitung ulang, lihat jumlah sinyal bergeser.",
  "Langkah berikutnya: uji coba dengan kelompok pembanding.",
];

const ROLE_NAME = { author: "Penyusun", student: "Siswa", mentor: "Mentor", admin: "Manajemen" };

/** Seconds on a 40 s axis. */
const TRACKS = [
  { who: "Siswa A", question: "1 + 1", clicks: [{ at: 0.8, label: "A · 0,8 dtk" }] },
  {
    who: "Siswa B",
    question: "2/3 + 1/4",
    clicks: [
      { at: 12, label: "B · 12 dtk" },
      { at: 25, label: "C · 25 dtk" },
      { at: 40, label: "A · 40 dtk" },
    ],
  },
];

export function Landing({ qr, tryUrl }: { qr: string; tryUrl: string }) {
  return (
    <>
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-[22px] font-extrabold tracking-tight">
          <LogoMark />
          LDE
        </Link>
        <p className="text-[13px] text-text-secondary">Learning Diagnostics Engine · semua nama rekaan</p>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <section className="mb-5 flex flex-wrap items-stretch gap-5">
          <div className="min-w-0 flex-[999_1_520px] rounded-[2rem] bg-foreground p-8 text-white [--accent-foreground:var(--lime-foreground)] [--accent-strong:#BDE63F] [--accent:var(--lime)] sm:p-10">
            <p className="inline-flex items-center gap-2.5 rounded-full bg-lime py-2 pr-4 pl-2.5 text-sm font-semibold text-lime-foreground">
              <span aria-hidden="true" className="flex size-5 items-center justify-center rounded-full bg-foreground text-lime">
                <Check size={12} strokeWidth={3.5} />
              </span>
              Diagnostik belajar untuk mentor dan siswa
            </p>
            <h1 className="mt-7 text-5xl leading-[1.02] sm:text-6xl lg:text-[68px]">
              Dua centang hijau yang sama. Dua{" "}
              <span className="text-lime">cerita berbeda</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85">
              Dari event perilaku saat latihan soal, sistem memberi mentor sinyal lengkap dengan bukti dan cara mengeceknya.
              Mentor tetap yang memutuskan.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton size="lg" href="/demo">
                Mulai demo
              </LinkButton>
              <LinkButton size="lg" variant="secondary" href="/try">
                Coba sendiri di ponsel
              </LinkButton>
            </div>
          </div>
          <div className="flex flex-[1_1_320px]">
            <div className="flex w-full flex-wrap content-center items-center gap-5 rounded-[2rem] bg-accent p-7 text-accent-foreground">
              {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL */}
              <img src={qr} width={150} height={150} alt={`Kode QR menuju ${tryUrl}`} className="rounded-2xl bg-white p-2" />
              <p className="min-w-0 text-[13px] leading-relaxed text-white/85">
                <span className="mb-1 block text-base font-bold text-white">Pindai dan coba</span>
                Kerjakan 10 soal sendiri, lalu lihat sinyalmu di layar mentor.
                <span className="mt-2 block font-mono text-xs break-all text-white/70">{tryUrl}</span>
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-[2.5rem] bg-surface-muted p-8 sm:p-10">
          <h2 className="text-3xl">
            <span lang="en">Same green tick, two very different stories</span>
          </h2>
          <p className="mt-2 text-sm text-text-secondary">Sumbu: detik sejak soal tampil. Titik: setiap klik opsi.</p>
          {TRACKS.map((t) => (
            <div key={t.who} className="mt-5 grid items-center gap-4 rounded-3xl bg-surface p-5 sm:grid-cols-[120px_1fr_90px]">
              <div>
                <p className="font-bold">{t.who}</p>
                <p className="text-[13px] text-text-secondary">Soal: {t.question}</p>
              </div>
              <div
                role="img"
                aria-label={`${t.who} memilih ${t.clicks.map((c) => c.label.replace("·", "pada")).join(", ")}`}
                className="relative mx-6 h-12"
              >
                <div aria-hidden="true" className="absolute inset-x-0 top-3 h-px bg-[var(--border-strong)]" />
                {t.clicks.map((c, i) => (
                  <div
                    key={c.label}
                    aria-hidden="true"
                    className="absolute top-1.5 flex -translate-x-1/2 flex-col items-center gap-2"
                    style={{ left: `${(c.at / 40) * 100}%` }}
                  >
                    <span
                      className={`size-3 rounded-full ${i === t.clicks.length - 1 ? "bg-success" : "border-2 border-text-secondary bg-surface"}`}
                    />
                    <span className="font-mono text-xs whitespace-nowrap">{c.label}</span>
                  </div>
                ))}
              </div>
              <p className="flex items-center gap-2 font-bold">
                <span className="flex size-5 items-center justify-center rounded-full bg-success text-background">
                  <Check size={13} aria-hidden="true" />
                </span>
                Benar
              </p>
            </div>
          ))}
          <div className="mt-8 grid gap-6 pt-2 md:grid-cols-2">
            <p>
              Nilai mencatat keduanya sebagai <strong>benar</strong>. Jejaknya bilang lain: Siswa B ragu di antara dua opsi yang
              memancing kesalahan menjumlah pembilang dan penyebut terpisah.
            </p>
            <p className="text-text-secondary">
              Sistem tidak memvonis Siswa B. Ia menyerahkan jejak ini ke mentor, beserta cara mengecek apakah memang ada yang
              perlu dibantu.
            </p>
          </div>
        </section>

        <section className="mt-24">
          <h2 className="max-w-xl text-4xl sm:text-5xl">Empat hal yang perlu dibawa pulang</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-2">
            {MESSAGES.map(([title, body], i) => (
              <li key={title} className="flex flex-col justify-between gap-8 rounded-[2rem] border border-border bg-surface p-8">
                <span className="font-mono text-[13px] text-accent-strong">0{i + 1}</span>
                <div>
                  <p className="text-2xl font-extrabold tracking-tight">{title}</p>
                  <p className="mt-2 max-w-sm leading-relaxed text-text-secondary">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-24 flex flex-wrap gap-10 rounded-[2.5rem] bg-foreground p-8 text-white sm:p-12">
          <div className="min-w-0 flex-[1_1_340px]">
            <h2 className="text-4xl">Semua yang dicatat, dalam satu daftar</h2>
            <p className="mt-3 leading-relaxed text-white/75">
              Sepuluh jenis event, tidak lebih. Siswa bisa membuka panel Event log kapan saja dan melihat persis apa yang dikirim.
            </p>
          </div>
          <div className="min-w-0 flex-[1_1_420px]">
            <ul className="flex flex-wrap gap-2.5 font-mono text-[13px]">
              {EVENTS.map((e) => (
                <li key={e} className="rounded-full bg-white/10 px-3.5 py-2">
                  {e}
                </li>
              ))}
            </ul>
            <p className="mt-4 font-mono text-[13px] text-white/70">tidak dicatat: posisi mouse · ketikan · kamera · mikrofon · layar</p>
          </div>
        </section>

        <section className="mt-24">
          <h2 className="text-4xl">Alur demo, sekitar 10 menit</h2>
          <p className="mt-2 text-sm text-text-secondary">Data lahir di layar siswa, jadi cerita dimulai dari sana.</p>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DEMO_STEPS.map((s, i) => (
              <li key={s.label} className="rounded-3xl border border-[var(--border-strong)] bg-surface p-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-foreground text-lg font-extrabold text-lime">
                    {i + 1}
                  </span>
                  <span className="rounded-full bg-surface-muted px-3 py-1 text-[12px] font-bold">{s.role ? ROLE_NAME[s.role] : "Publik"}</span>
                </div>
                <p className="mt-4 text-lg font-extrabold tracking-tight">{s.label}</p>
                <p className="font-mono text-[13px] text-text-secondary">{s.time}</p>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{HOW[i]}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-3 px-4 pt-5 pb-14 sm:px-8">
        <p className="text-[13px] text-text-secondary">
          PoC ini membuktikan alurnya berjalan. Belum membuktikan siswa belajar lebih banyak.
        </p>
        <Link className="text-[13px] font-semibold text-accent underline" href="/demo">
          Pilih peran
        </Link>
      </footer>
    </>
  );
}
