import { SEGMENT_LABEL } from "@/shared/domain";
import { SEGMENT_BG } from "@/shared/ui/SegmentBadge";
import type { TopicMap } from "../types";

export function TopicMapView({ map, columns = true }: { map: TopicMap; columns?: boolean }) {
  if (map.length === 0) return <p className="text-sm text-text-secondary">Peta topik muncul setelah kamu berlatih.</p>;
  return (
    <div className={columns ? "grid gap-6 md:grid-cols-3" : "grid gap-6"}>
      {map.map((topic) => (
        <div key={topic.topicId} className="rounded-[var(--radius-surface)] border border-border bg-surface p-6">
          <h3 className="text-lg">{topic.name}</h3>
          <ul className="mt-2.5">
            {topic.subtopics.map((sub) => (
              <li key={sub.id} className="flex items-stretch gap-3 border-t border-border py-2.5">
                <span aria-hidden="true" className={`w-2 shrink-0 rounded-full ${SEGMENT_BG[sub.segment]}`} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm text-text-secondary">{sub.name}</span>
                  <span className="text-sm font-medium">{SEGMENT_LABEL.student[sub.segment]}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
