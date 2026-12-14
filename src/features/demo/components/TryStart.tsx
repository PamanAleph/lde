"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/arc/button/button";
import type { ActionResult } from "@/shared/domain";
import { startGuest } from "../actions";

/** startSession belongs to the student feature, so the page passes it in. */
export function TryStart({
  startSession,
}: {
  startSession: (examId: string) => Promise<ActionResult<{ sessionId: string }>>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        size="lg"
        className="w-full"
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const guest = await startGuest();
            if (!guest.ok) return setError(guest.error.message);
            const session = await startSession(guest.data.examId);
            if (!session.ok) return setError(session.error.message);
            router.push(`/student/session/${session.data.sessionId}`);
          })
        }
      >
        Mulai mengerjakan
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      ) : null}
    </>
  );
}
