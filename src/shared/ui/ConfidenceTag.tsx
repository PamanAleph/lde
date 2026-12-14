import { CONFIDENCE_LABEL, type Confidence } from "@/shared/domain";

export function ConfidenceTag({ confidence }: { confidence: Confidence }) {
  return <span className="text-[13px] text-text-secondary">Keyakinan: {CONFIDENCE_LABEL[confidence]}</span>;
}
