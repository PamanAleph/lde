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
    <article className="flex flex-col gap-3">
      <p className="text-[13px] text-text-secondary">Ringkasan mingguan · minggu {fmtDay(weekOf)}</p>
      <Heading className="text-2xl">Kabar belajar {childName}</Heading>
      <div className="border-b border-border">
        {paragraphs.map((paragraph, i) => (
          <div key={i} className="border-t border-border py-3">
            {labelled && <p className="text-[13px] text-text-secondary">{LABELS[i]}</p>}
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
