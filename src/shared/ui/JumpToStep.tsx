"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import { pickRole } from "@/shared/auth/actions";
import { DEMO_STEPS, type DemoStep } from "./steps";

/** Switches role without going through the login page again. */
export function JumpToStep({ variant = "menu" }: { variant?: "menu" | "list" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (step: DemoStep) =>
    start(async () => {
      if (step.role) await pickRole(step.role, step.path);
      else router.push(step.path);
    });

  if (variant === "menu") {
    return (
      <DropdownMenu
        label="Lompat ke langkah"
        items={DEMO_STEPS.map((s, i) => ({ label: `${i + 1}. ${s.label}`, onSelect: () => go(s), disabled: pending }))}
      />
    );
  }
  return (
    <nav aria-label="Langkah demo">
      <ol>
        {DEMO_STEPS.map((s, i) => (
          <li key={s.label} className="border-t border-border last:border-b">
            <button
              type="button"
              disabled={pending}
              onClick={() => go(s)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-1 text-left hover:bg-surface-muted"
            >
              <span className="w-5 font-mono text-[13px] text-text-secondary">{i + 1}</span>
              <span className="flex-1">{s.label}</span>
              <span className="font-mono text-[13px] text-text-secondary">{s.time}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
