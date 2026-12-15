"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { JumpToStep } from "./JumpToStep";

export type NavItem = { href: string; label: string; match?: string[] };

export function RoleNav({ role, items, who }: { role: string; items: NavItem[]; who?: string }) {
  const path = usePathname();
  const active = items.reduce<NavItem | undefined>((best, item) => {
    const hit = [item.href, ...(item.match ?? [])].some((p) => path === p || path.startsWith(`${p}/`));
    return hit && (!best || item.href.length > best.href.length) ? item : best;
  }, undefined);
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8">
        <nav aria-label={role} className="flex flex-wrap items-center">
          <Link href="/" className="inline-flex min-h-16 items-center gap-2.5 pr-5 text-xl font-extrabold tracking-tight">
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-[10px] bg-accent">
              <span className="size-2.5 rounded-full bg-[var(--lime)]" />
            </span>
            LDE
          </Link>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active === item ? "page" : undefined}
              className="my-2 inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-text-secondary hover:bg-surface-muted aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 py-2">
          {who ? <span className="text-[13px] text-text-secondary">{who}</span> : null}
          <JumpToStep />
        </div>
      </div>
    </header>
  );
}
