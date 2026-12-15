import { fmtDay } from "./format";

const LABELS = ["Kemajuan", "Satu fokus minggu depan", "Cara mendukung di rumah"];

/** Shared by the mentor preview and /family/[token] so both show the same thing. */
export function FamilySummaryCard({
  childName,
  mentorName,
  weekOf,
  text,
  expiresAt,
  headingLevel = 2,
}: {
  childName: string;
  mentorName: string;
  weekOf: string;
  text: string;
  expiresAt?: string;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const parts = text.split("\n").map((part) => part.trim());
  const labelled = parts.length === LABELS.length && parts.every(Boolean);
  const paragraphs = labelled ? parts : text.split(/\n+/).filter(Boolean);
  return (
    <article className="flex flex-col gap-4 rounded-[2rem] bg-surface p-6 shadow-[var(--shadow-resting)] ring-1 ring-border">
      <p className="self-start rounded-full bg-[var(--lime)] px-3 py-1 text-[12px] font-bold text-[#22210A]">Ringkasan mingguan · minggu {fmtDay(weekOf)}</p>
      <Heading className="text-3xl leading-tight">Kabar belajar {childName}</Heading>
      <div className="flex flex-col gap-3">
        {paragraphs.map((paragraph, i) => (
          <div key={i} className="rounded-2xl bg-surface-muted p-4">
            {labelled && <p className="text-[13px] font-bold text-accent-strong">{LABELS[i]}</p>}
            <p className={labelled ? "mt-1" : undefined}>{paragraph}</p>
          </div>
        ))}
      </div>
      <p className="text-[13px] text-text-secondary">
        Dibaca dan disetujui oleh {mentorName}, mentor {childName}.
        {expiresAt ? ` Tautan ini berlaku sampai ${fmtDay(expiresAt)}.` : " Ada pertanyaan? Balas lewat mentor."}
      </p>
    </article>
  );
}
