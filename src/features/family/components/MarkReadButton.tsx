"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/arc/button/button";
import { markRead } from "../actions";

export function MarkReadButton({ token, read }: { token: string; read: boolean }) {
  const [done, setDone] = useState(read);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) {
    return (
      <p role="status" className="text-center">
        Terima kasih, sudah ditandai dibaca
      </p>
    );
  }
  return (
    <>
      <Button
        size="lg"
        className="w-full"
        loading={pending}
        onClick={() =>
          start(async () => {
            const result = await markRead(token);
            if (result.ok) setDone(true);
            else setError(result.error.message);
          })
        }
      >
        Tandai sudah dibaca
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      ) : null}
    </>
  );
}
