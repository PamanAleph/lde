import { Check, X } from "lucide-react";
import Link from "next/link";
import { TryStart } from "@/features/demo/components/TryStart";
import { getTryInfo } from "@/features/demo/server/queries";
import { startSession } from "@/features/student/actions";
import { Panel } from "@/shared/ui/Panel";

export const dynamic = "force-dynamic";

export default async function Page() {
  const info = await getTryInfo();
  const facts = [
    [info.questionCount, "soal"],
    [Math.round(info.timeLimitSec / 60), "menit"],
    [info.subtopicCount, "subtopik"],
  ] as const;
  return (
    <main className="mx-auto flex min-h-screen max-w-[430px] flex-col gap-5 px-5 pt-5 pb-16">
      <Link href="/" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-[10px] bg-accent">
          <span className="size-2.5 rounded-full bg-[var(--lime)]" />
        </span>
        LDE
      </Link>
      <div>
        <h1 className="text-4xl">Kerjakan {info.questionCount} soal, lalu lihat apa yang dilihat mentor</h1>
        <p className="mt-2 text-[13px] text-text-secondary">Kamu masuk sebagai tamu</p>
      </div>
      <Panel>
        <p className="inline-block rounded-full bg-[var(--lime)] px-3 py-1 text-[12px] font-bold text-[#22210A]">Paket ujian demo</p>
        <p className="mt-2 text-lg font-bold">{info.title}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          {facts.map(([value, unit]) => (
            <div key={unit} className="flex flex-col-reverse">
              <dt className="text-[13px] text-text-secondary">{unit}</dt>
              <dd className="font-mono text-xl">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] text-text-secondary">
          Semua orang mengerjakan soal yang sama. Hanya urutan opsi yang diacak.
        </p>
      </Panel>
      <div>
        <p className="text-sm font-medium">Yang dicatat selama kamu mengerjakan</p>
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            Soal yang tampil, opsi yang kamu klik, dan waktunya
          </li>
          <li className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            Saat kamu membuka petunjuk, melewati, atau kembali ke soal
          </li>
          <li className="flex gap-2">
            <X size={16} className="mt-0.5 shrink-0 text-segment-weak" aria-hidden="true" />
            Tidak ada kamera, mikrofon, ketikan, atau rekaman layar
          </li>
        </ul>
      </div>
      <p className="text-[13px] text-text-secondary">
        Akun tamu ini tanpa nama dan dihapus saat demo direset atau setelah 24 jam.
      </p>
      <div className="mt-auto">
        <TryStart startSession={startSession} />
      </div>
    </main>
  );
}
