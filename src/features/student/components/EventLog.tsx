"use client";

import { useState } from "react";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/arc/drawer/drawer";
import { JsonViewer } from "@/components/arc/json-viewer/json-viewer";
import { fmtNum } from "@/shared/ui/format";
import type { TrackerState } from "../tracker/tracker";

const NOTE = "tidak ada kamera, mikrofon, ketikan, atau rekaman layar";

/** Lists exactly the objects that are posted to /api/events. */
function Entries({ state }: { state: TrackerState }) {
  const [open, setOpen] = useState<string | null>(null);
  if (state.log.length === 0) return <p className="px-6 py-4 text-[13px] text-text-secondary">Belum ada event.</p>;
  return (
    <ol className="max-h-[60vh] overflow-y-auto py-2 font-mono text-xs" data-testid="event-log">
      {state.log.map((e) => (
        <li key={e.eventId} className="border-b border-border px-6 py-2.5">
          <div className="flex justify-between gap-3">
            <span className="font-medium">{e.type}</span>
            <span className="text-text-secondary">
              seq {e.seq} · {fmtNum(e.monoMs, 1)} ms
            </span>
          </div>
          <div className="mt-0.5 break-all text-text-secondary">{JSON.stringify(e.payload)}</div>
          <button
            type="button"
            aria-expanded={open === e.eventId}
            onClick={() => setOpen(open === e.eventId ? null : e.eventId)}
            className="mt-1 min-h-6 cursor-pointer text-accent"
          >
            {open === e.eventId ? "Tutup isi lengkap" : "Isi lengkap"}
          </button>
          {open === e.eventId ? (
            <JsonViewer data={e} rootName="event" label="Isi event" defaultExpandDepth={2} searchable={false} copyable={false} showPath={false} />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function Footer({ state }: { state: TrackerState }) {
  return (
    <div className="border-t border-border px-6 py-3 text-xs text-text-secondary">
      <p>
        Antrean lokal: <span className="font-mono">{state.queued}</span> event · {NOTE}
      </p>
      {state.error ? (
        <p role="status" className="mt-1 text-danger">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

export function EventLogPanel({ state }: { state: TrackerState }) {
  const [open, setOpen] = useState(true);
  return (
    <aside aria-label="Event log" className="hidden min-w-0 flex-col bg-surface-muted lg:flex lg:w-[400px]">
      <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h2 className="text-base">Event log</h2>
          <p className="text-[13px] text-text-secondary">Hanya ini yang dicatat. Terkirim tiap 5 detik atau 20 event.</p>
        </div>
        <Button variant="secondary" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Tutup" : "Buka"}
        </Button>
      </div>
      {open ? <Entries state={state} /> : null}
      {open ? <Footer state={state} /> : null}
    </aside>
  );
}

export function EventLogDrawer({ state }: { state: TrackerState }) {
  return (
    <div className="lg:hidden">
      <Drawer>
        <DrawerTrigger asChild>
          <Button variant="secondary" size="sm">
            Event log
          </Button>
        </DrawerTrigger>
        <DrawerContent title="Event log" description="Hanya ini yang dicatat">
          <Entries state={state} />
          <Footer state={state} />
        </DrawerContent>
      </Drawer>
    </div>
  );
}
