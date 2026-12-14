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
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8">
        <nav aria-label={role} className="flex flex-wrap items-center">
          <Link href="/" className="inline-flex min-h-14 items-center pr-3 font-medium">
            LDE
          </Link>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active === item ? "page" : undefined}
              className="inline-flex min-h-14 items-center px-3 text-sm text-text-secondary aria-[current=page]:text-foreground aria-[current=page]:shadow-[inset_0_-2px_0_var(--accent)]"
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
