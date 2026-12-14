import { SEGMENT_LABEL, type Segment } from "@/shared/domain";

export const SEGMENT_BG: Record<Segment, string> = {
  mastered: "bg-segment-mastered",
  slow: "bg-segment-slow",
  growing: "bg-segment-growing",
  weak: "bg-segment-weak",
  insufficient: "hatched",
};

/** Segment colour is always paired with its label. */
export function SegmentBadge({ segment, audience }: { segment: Segment; audience: "mentor" | "student" }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium">
      <span aria-hidden="true" className={`size-3 shrink-0 rounded-[3px] ${SEGMENT_BG[segment]}`} />
      {SEGMENT_LABEL[audience][segment]}
    </span>
  );
}
