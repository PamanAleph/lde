import type { HTMLAttributes } from "react";

/** Plain bordered surface for content that Arc Card's title/description anatomy does not fit. */
export function Panel({ className = "", ...props }: HTMLAttributes<HTMLElement>) {
  return <section {...props} className={`rounded-[var(--radius-surface)] border border-border bg-surface p-6 shadow-[var(--shadow-resting)] ${className}`} />;
}
