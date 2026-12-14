"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, type ButtonVariant } from "@/components/arc/button/button";
import { startSession } from "../actions";

export function StartExamButton({
  examId,
  children,
  variant = "primary",
  label,
}: {
  examId: string;
  children: React.ReactNode;
  variant?: ButtonVariant;
  label?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        loading={pending}
        aria-label={label}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startSession(examId);
            if (result.ok) router.push(`/student/session/${result.data.sessionId}`);
            else setError(result.error.message);
          })
        }
      >
        {children}
      </Button>
      {error ? (
        <span role="alert" className="text-[13px] text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}
