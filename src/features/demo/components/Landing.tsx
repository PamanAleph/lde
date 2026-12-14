import { Check } from "lucide-react";
import Link from "next/link";
import { LinkButton } from "@/shared/ui/LinkButton";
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
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-4 py-4 sm:px-8">
          <span className="font-medium">LDE</span>
          <span className="text-[13px] text-text-secondary">Learning Diagnostics Engine · semua nama rekaan</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <section className="flex flex-wrap items-center gap-10 py-16">
          <div className="min-w-0 flex-[1_1_560px]">
            <h1 className="text-4xl leading-tight sm:text-5xl">Dua centang hijau yang sama. Dua cerita yang sangat berbeda</h1>
            <p className="mt-5 max-w-xl text-text-secondary">
              Dari event perilaku saat latihan soal, sistem memberi mentor sinyal lengkap dengan bukti dan cara mengeceknya.
              Mentor tetap yang memutuskan.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <LinkButton size="lg" href="/demo">
                Mulai demo
              </LinkButton>
              <LinkButton size="lg" variant="secondary" href="/try">
                Coba sendiri di ponsel
              </LinkButton>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL */}
            <img src={qr} width={160} height={160} alt={`Kode QR menuju ${tryUrl}`} className="rounded-xl border border-border" />
            <p className="max-w-40 text-[13px] text-text-secondary">
              Pindai untuk mengerjakan 10 soal sendiri, lalu lihat sinyalmu di layar mentor.
              <span className="mt-1 block font-mono break-all">{tryUrl}</span>
            </p>
          </div>
        </section>

        <section className="rounded-[var(--radius-surface)] border border-border p-6">
          <h2 className="text-[22px]">
            <span lang="en">Same green tick, two very different stories</span>
          </h2>
          <p className="mt-1 text-[13px] text-text-secondary">Sumbu: detik sejak soal tampil. Titik: setiap klik opsi.</p>
          {TRACKS.map((t) => (
            <div key={t.who} className="mt-6 grid items-center gap-4 sm:grid-cols-[120px_1fr_90px]">
              <div>
                <p className="font-medium">{t.who}</p>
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
              <p className="flex items-center gap-2 font-medium">
                <span className="flex size-5 items-center justify-center rounded-full bg-success text-background">
                  <Check size={13} aria-hidden="true" />
                </span>
                Benar
              </p>
            </div>
          ))}
          <div className="mt-8 grid gap-6 border-t border-border pt-5 md:grid-cols-2">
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

        <section className="mt-24 flex flex-wrap gap-10">
          <h2 className="flex-[1_1_300px] text-3xl">Empat hal yang perlu dibawa pulang</h2>
          <ol className="min-w-0 flex-[2_1_480px]">
            {MESSAGES.map(([title, body], i) => (
              <li key={title} className="grid grid-cols-[48px_1fr] border-t border-border py-4">
                <span className="font-mono text-[13px] text-text-secondary">0{i + 1}</span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-text-secondary">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-24 flex flex-wrap gap-10">
          <div className="min-w-0 flex-[1_1_360px]">
            <h2 className="text-3xl">Semua yang dicatat, dalam satu daftar</h2>
            <p className="mt-3 text-text-secondary">
              Sepuluh jenis event, tidak lebih. Siswa bisa membuka panel Event log kapan saja dan melihat persis apa yang dikirim.
            </p>
          </div>
          <div className="min-w-0 flex-[1_1_420px] font-mono">
            <ul className="grid grid-cols-2 gap-x-6 text-sm">
              {EVENTS.map((e) => (
                <li key={e} className="border-t border-border py-2">
                  {e}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-text-secondary">tidak dicatat: posisi mouse · ketikan · kamera · mikrofon · layar</p>
          </div>
        </section>

        <section className="mt-24">
          <h2 className="text-3xl">Alur demo, sekitar 10 menit</h2>
          <p className="mt-2 text-[13px] text-text-secondary">Data lahir di layar siswa, jadi cerita dimulai dari sana.</p>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DEMO_STEPS.map((s, i) => (
              <li key={s.label} className="border-t-2 border-foreground pt-3">
                <p className="font-mono text-[13px] text-text-secondary">
                  {s.time} · {i + 1}
                </p>
                <p className="mt-1 font-medium">{s.label}</p>
                <p className="mt-1 text-[13px] text-text-secondary">{HOW[i]}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-3 px-4 pt-5 pb-14 sm:px-8">
          <p className="text-[13px] text-text-secondary">
            PoC ini membuktikan alurnya berjalan. Belum membuktikan siswa belajar lebih banyak.
          </p>
          <Link className="text-[13px] text-accent underline" href="/demo">
            Pilih peran
          </Link>
        </div>
      </footer>
    </>
  );
}
