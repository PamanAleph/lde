import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl">{title}</h1>
        {description ? <p className="mt-1.5 max-w-3xl text-[13px] text-text-secondary">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
