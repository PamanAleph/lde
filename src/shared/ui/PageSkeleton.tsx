/** Shown while a page waits for its data. Renders inside the role layout's <main>. */
export function PageSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Memuat data</span>
      <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
        <div className="h-10 w-64 max-w-full rounded-xl bg-surface-muted" />
        <div className="mt-3 h-4 w-96 max-w-full rounded-lg bg-surface-muted" />
        <div className="mt-8 h-40 rounded-[2rem] bg-surface-muted" />
        <div className="mt-6 h-64 rounded-[2rem] bg-surface-muted" />
      </div>
    </div>
  );
}
