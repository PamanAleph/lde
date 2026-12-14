/** Template-based weekly summary. Uses approved signals only and no mentor vocabulary. */
import "server-only";
import { and, eq } from "drizzle-orm";
import * as t from "@/shared/db/schema";
import { KIND_LABEL, SEGMENT_LABEL, type SignalKind } from "@/shared/domain";
import { cohortFeedback, topicName, type Scope } from "./data";

const FOCUS: Record<SignalKind, (topic: string) => string> = {
  D1: (topic) => `membaca soal ${topic} sampai selesai sebelum menjawab`,
  D1_VERIFY: (topic) => `menjelaskan cara mengerjakan soal ${topic}`,
  D2: (topic) => `percaya pada alasan pertama di soal ${topic}`,
  D3: (topic) => `berlatih kecepatan di ${topic}`,
  D4: (topic) => `membetulkan satu pola hitung di ${topic}`,
  WEAK: (topic) => `mempelajari ulang ${topic} pelan-pelan`,
};
const SUPPORT: Record<SignalKind, string> = {
  D1: "Ajak membacakan soal dengan suara pelan sebelum memilih.",
  D1_VERIFY: "Minta ia mengajarkan satu soal kepada Anda.",
  D2: "Tanyakan alasannya sebelum ia mengganti jawaban.",
  D3: "Temani latihan singkat 10 menit dengan pewaktu santai.",
  D4: "Minta ia menjelaskan langkahnya pada dua soal.",
  WEAK: "Temani mengulang contoh dasar 10 menit tanpa terburu-buru.",
};

export async function buildDraft(scope: Scope, studentId: string) {
  const name = scope.members.get(studentId)!.displayName;
  // Only the newest verdict on a suggestion counts.
  const newest = new Map(
    (await cohortFeedback(scope)).filter((f) => f.matchKey.startsWith(`${studentId}:`)).map((f) => [f.matchKey, f]),
  );
  const approved = [...newest.values()]
    .filter((f) => f.verdict === "agree" || f.verdict === "done")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const scores = await scope.db
    .select()
    .from(t.topicScores)
    .where(and(eq(t.topicScores.studentId, studentId), eq(t.topicScores.ruleVersionId, scope.version.id)));
  const best = scores
    .filter((s) => scope.topics.find((x) => x.id === s.topicId)?.level === "topik" && s.confidence !== "low")
    .sort((a, b) => b.spt! - a.spt!)[0];

  const progress = best
    ? `${name} berlatih rutin. ${topicName(scope, best.topicId)}: ${SEGMENT_LABEL.student[best.segment].toLowerCase()}.`
    : `${name} sudah mulai berlatih minggu ini.`;
  const latest = approved.at(-1);
  const [, topicId, kind] = latest ? (latest.matchKey.split(":") as [string, string, SignalKind]) : [];
  const focus = kind
    ? `Fokus berikutnya: ${FOCUS[kind](topicName(scope, topicId!).toLowerCase())}.`
    : "Fokus berikutnya: menjaga latihan tetap teratur.";
  const support = kind ? `Di rumah: ${SUPPORT[kind]}` : "Di rumah: tanyakan satu hal yang ia pelajari hari ini.";

  return {
    draft: [progress, focus, support].join("\n"),
    sources: [
      ...new Set(
        approved.map((f) => {
          const [, topic, k] = f.matchKey.split(":") as [string, string, SignalKind];
          return `${KIND_LABEL[k]} di ${topicName(scope, topic)}, disetujui mentor`;
        }),
      ),
    ],
  };
}
