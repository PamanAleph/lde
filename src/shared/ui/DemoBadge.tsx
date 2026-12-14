import { Badge } from "@/components/arc/badge/badge";

export function DemoBadge() {
  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-40">
      <Badge pill outline size="sm" className="font-mono">
        data demo
      </Badge>
    </div>
  );
}
