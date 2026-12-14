import { ulid } from "ulid";
import { MAX_BATCH, type ClientEvent, type EventType } from "@/shared/events";
import { loadEvents, removeEvents, saveEvent } from "./storage";

export const APP_VERSION = "0.1.0";
export const FLUSH_MS = 5000;
export const FLUSH_COUNT = 20;
const LOG_LIMIT = 200;
const ENDPOINT = "/api/events";

export type PayloadOf<T extends EventType> = Extract<ClientEvent, { type: T }>["payload"];
export type TrackerState = { log: ClientEvent[]; queued: number; error: string | null };

export const emptyState: TrackerState = { log: [], queued: 0, error: null };

export class EventTracker {
  private queue: ClientEvent[] = [];
  private log: ClientEvent[] = [];
  private seq: number;
  private inFlight: Promise<boolean> | null = null;
  private rejected = 0;
  private error: string | null = null;
  private ready: Promise<boolean> | null = null;
  private listeners = new Set<() => void>();
  private state: TrackerState = emptyState;

  constructor(private readonly session: { sessionId: string; studentId: string; nextSeq: number }) {
    this.seq = session.nextSeq;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  private publish() {
    this.state = { log: this.log, queued: this.queue.length, error: this.error };
    this.listeners.forEach((l) => l());
  }

  /** Restores unsent events from IndexedDB. Resolves true when this session has not emitted anything yet. */
  init() {
    this.ready ??= loadEvents().then((stored) => {
      // Events of another student would be refused by the server, so they stay untouched.
      const mine = stored.filter((e) => e.studentId === this.session.studentId);
      const known = new Set(this.queue.map((e) => e.eventId));
      this.queue = [...mine.filter((e) => !known.has(e.eventId)), ...this.queue].sort(
        (a, b) => a.clientTs.localeCompare(b.clientTs) || a.seq - b.seq,
      );
      const current = mine.filter((e) => e.sessionId === this.session.sessionId);
      this.seq = Math.max(this.seq, ...current.map((e) => e.seq + 1));
      this.log = current.sort((a, b) => b.seq - a.seq);
      this.publish();
      return this.seq === 1;
    });
    return this.ready;
  }

  emit<T extends EventType>(type: T, payload: PayloadOf<T>) {
    const event = {
      eventId: ulid(),
      studentId: this.session.studentId,
      sessionId: this.session.sessionId,
      seq: this.seq++,
      clientTs: new Date().toISOString(),
      monoMs: performance.now(),
      appVersion: APP_VERSION,
      type,
      payload,
    } as ClientEvent;
    this.queue.push(event);
    this.log = [event, ...this.log].slice(0, LOG_LIMIT);
    void saveEvent(event);
    this.publish();
    if (this.queue.length >= FLUSH_COUNT) void this.flush();
  }

  /** Sends one batch. Only one request is in flight; events are deleted only after a 200. */
  flush(): Promise<boolean> {
    if (this.inFlight) return this.inFlight;
    if (this.queue.length === 0) return Promise.resolve(true);
    this.inFlight = this.send(this.queue.slice(0, MAX_BATCH)).finally(() => {
      this.inFlight = null;
      this.publish();
    });
    return this.inFlight;
  }

  private async send(batch: ClientEvent[]) {
    const ids = batch.map((e) => e.eventId);
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ events: batch }),
      });
      if (response.ok) {
        this.drop(ids);
        await removeEvents(ids);
        this.error = null;
        return true;
      }
      if (response.status === 400 || response.status === 403) {
        // Retrying cannot succeed and would block later events. The IndexedDB copy is kept.
        this.drop(ids);
        this.rejected += ids.length;
        this.error = `${this.rejected} event ditolak server`;
        return false;
      }
      this.error = "Pengiriman gagal, akan dicoba lagi";
    } catch {
      this.error = "Tidak ada koneksi, akan dicoba lagi";
    }
    return false;
  }

  private drop(ids: string[]) {
    const sent = new Set(ids);
    this.queue = this.queue.filter((e) => !sent.has(e.eventId));
  }

  /** Sends everything; false when a batch fails. */
  async flushAll() {
    await this.init();
    while (this.queue.length > 0) if (!(await this.flush())) return false;
    return true;
  }

  /** For page close. The server ignores duplicates of anything already in flight. */
  beacon() {
    for (let i = 0; i < this.queue.length; i += MAX_BATCH) {
      const body = JSON.stringify({ events: this.queue.slice(i, i + MAX_BATCH) });
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
    }
  }
}
