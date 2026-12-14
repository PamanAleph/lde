import { fmtDay } from "./format";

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
  return (
    <article className="flex flex-col gap-3">
      <p className="text-[13px] text-text-secondary">Ringkasan mingguan · minggu {fmtDay(weekOf)}</p>
      <Heading className="text-2xl">Kabar belajar {childName}</Heading>
      <div className="border-b border-border">
        {text
          .split(/\n+/)
          .filter(Boolean)
          .map((paragraph, i) => (
            <p key={i} className="border-t border-border py-3">
              {paragraph}
            </p>
          ))}
      </div>
      <p className="text-[13px] text-text-secondary">
        Dibaca dan disetujui oleh {mentorName}, mentor {childName}.
        {expiresAt ? ` Tautan ini berlaku sampai ${fmtDay(expiresAt)}.` : " Ada pertanyaan? Balas lewat mentor."}
      </p>
    </article>
  );
}
