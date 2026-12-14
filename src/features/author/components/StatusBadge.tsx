import { Badge, type BadgeTone } from "@/components/arc/badge/badge";
import type { QuestionStatus } from "@/shared/domain";

const TONE: Record<QuestionStatus, BadgeTone> = {
  draf: "neutral",
  ditinjau: "neutral",
  kalibrasi: "info",
  aktif: "success",
  ditandai: "warning",
  pensiun: "neutral",
};

export function StatusBadge({ status }: { status: QuestionStatus }) {
  return (
    <Badge tone={TONE[status]} pill>
      {status}
    </Badge>
  );
}
