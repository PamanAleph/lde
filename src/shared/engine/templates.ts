import type { SignalKind } from "@/shared/domain";
import { num, pct } from "./math";

export type CardText = { finding: string; evidence: string; action: string; howToCheck: string };

export function cardText(
  kind: SignalKind,
  topic: string,
  f: Record<string, number>,
  tag?: { code: string; label: string },
): CardText {
  switch (kind) {
    case "D4":
      return {
        finding: `Kesalahan berulang di ${topic}: ${tag?.label} (${tag?.code}).`,
        evidence: `${f.count} dari ${f.wrong} jawaban salah memilih opsi dengan pola ini, di ${f.sessions} sesi.`,
        action: "Bahas kesalahan berpikir ini dengan dua contoh soal.",
        howToCheck: "Beri dua soal sejenis dan minta siswa menjelaskan tiap langkahnya.",
      };
    case "D1":
      return {
        finding: `Kemungkinan menebak di ${topic}.`,
        evidence: `${f.fast} jawaban sangat cepat, hanya ${f.fastCorrect} yang benar.`,
        action: "Bicarakan kesiapan belajar, cek pemahaman, dan turunkan tingkat kesulitan sementara.",
        howToCheck: "Minta siswa mengerjakan dua soal sedang sambil menyebutkan alasan pilihannya.",
      };
    case "D1_VERIFY":
      return {
        finding: `Perlu dicek mentor: jawaban sulit di ${topic} sangat cepat dan benar.`,
        evidence: `${f.hardCorrect} soal sulit benar dengan median ${num(f.sec, 1)} detik; ${f.fastCorrect} dari ${f.fast} jawaban cepat benar.`,
        action: "Minta siswa mengerjakan satu soal sulit sambil bersuara.",
        howToCheck: "Dengarkan apakah langkahnya runtut pada soal yang belum pernah dilihat.",
      };
    case "D2":
      return {
        finding: `Ragu-ragu di ${topic}: mengganti jawaban cenderung merugikan.`,
        evidence: `${f.changed} dari ${f.total} jawaban diganti berkali-kali; pilihan pertama benar ${f.firstCorrect}, pilihan akhir benar ${f.finalCorrect}.`,
        action: "Minta siswa menyebutkan alasan sebelum mengganti jawaban dan percaya pada penalaran pertama.",
        howToCheck: "Pada sesi berikutnya, bandingkan pilihan pertama dan akhir.",
      };
    case "D3":
      return {
        finding: `Paham tapi lambat di ${topic}.`,
        evidence: `Akurasi berbobot ${pct(f.acc)}, waktu ${num(f.ratio)} kali kebiasaan siswa sendiri.`,
        action: "Latihan berbatas waktu bertahap; ajarkan eliminasi opsi dan estimasi.",
        howToCheck: "Beri lima soal dengan batas waktu dan catat apakah akurasinya bertahan.",
      };
    case "WEAK":
      return {
        finding: `Belum paham ${topic}.`,
        evidence: `SPT ${Math.round(f.spt)} dari ${f.answers} jawaban di ${f.sessions} sesi.`,
        action: "Jelaskan ulang mulai dari subtopik dengan skor terendah, lalu latihan bertahap.",
        howToCheck: "Minta siswa menjelaskan satu contoh, lalu kerjakan tiga soal mudah.",
      };
  }
}
