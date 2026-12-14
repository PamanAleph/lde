"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult, Verdict } from "@/shared/domain";
import { reviewSignal, undoReview } from "../actions";

/** Decide or undo, then refresh the server data. */
export function useReview(signalId: string, onDone?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<ActionResult<unknown>>) =>
    start(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      router.refresh();
      onDone?.();
    });
  return {
    pending,
    error,
    decide: (verdict: Verdict, note?: string) => run(() => reviewSignal(signalId, verdict, note)),
    undo: () => run(() => undoReview(signalId)),
  };
}
