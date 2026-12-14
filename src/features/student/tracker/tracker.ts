import { ulid } from "ulid";
import { MAX_BATCH, type ClientEvent, type EventType } from "@/shared/events";
import { loadEndMarker, loadEvents, removeEvents, saveEndMarker, saveEvent } from "./storage";

export const APP_VERSION = "0.1.0";
export const FLUSH_MS = 5000;
export const FLUSH_COUNT = 20;
const LOG_LIMIT = 200;
const ENDPOINT = "/api/events";

export type PayloadOf<T extends EventType> = Extract<ClientEvent, { type: T }>["payload"];
export type TrackerState = { log: ClientEvent[]; queued: number; error: string | null };

/** "ended": this session already emitted session_end, so it must not be resumed. */
export type SessionStatus = "fresh" | "resume" | "ended";

export const emptyState: TrackerState = { log: [], queued: 0, error: null };

export class EventTracker {
  private queue: ClientEvent[] = [];
  private log: ClientEvent[] = [];
  private seq: number;
  private inFlight: Promise<boolean> | null = null;
  private rejected = 0;
  private error: string | null = null;
  private ready: Promise<SessionStatus> | null = null;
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

  /** Restores unsent events from IndexedDB, plus a session_end that may not have reached it. */
  init() {
    this.ready ??= loadEvents().then((stored) => {
      const marker = loadEndMarker(this.session.sessionId);
      if (marker && !stored.some((e) => e.eventId === marker.eventId)) stored = [...stored, marker];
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
      if (current.some((e) => e.type === "session_end")) return "ended";
      return this.seq === 1 ? "fresh" : "resume";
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
    if (event.type === "session_end") saveEndMarker(event);
    void saveEvent(event);
    this.publish();
    if (this.queue.length >= FLUSH_COUNT) void this.flush();
  }

  /**
   * One batch holds one session, the current one first: the server refuses a whole batch for one bad session,
   * so leftovers from an earlier session must never travel with new events.
   */
  private nextBatch(queue: ClientEvent[]) {
    const current = this.session.sessionId;
    const sessionId = queue.some((e) => e.sessionId === current) ? current : queue[0]?.sessionId;
    return queue.filter((e) => e.sessionId === sessionId).slice(0, MAX_BATCH);
  }

  private pending() {
    return this.queue.some((e) => e.sessionId === this.session.sessionId);
  }

  /** Sends one batch. Only one request is in flight. */
  flush(): Promise<boolean> {
    if (this.inFlight) return this.inFlight;
    if (this.queue.length === 0) return Promise.resolve(true);
    this.inFlight = this.send(this.nextBatch(this.queue)).finally(() => {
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
        // Retrying cannot succeed and would block later events.
        this.drop(ids);
        // Leftovers of an earlier session can never be delivered: forget them for good.
        if (batch[0]!.sessionId !== this.session.sessionId) {
          await removeEvents(ids);
          return true;
        }
        // The current session keeps its IndexedDB copy.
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

  /** Sends everything of the current session; false when a batch fails. Leftovers follow on the flush timer. */
  async flushAll() {
    await this.init();
    // A leftover batch may be in flight; its outcome does not matter here.
    await this.inFlight;
    while (this.pending()) if (!(await this.flush())) return false;
    return true;
  }

  /** For page close. The server ignores duplicates of anything already in flight. */
  beacon() {
    let rest = this.queue;
    while (rest.length > 0) {
      const batch = this.nextBatch(rest);
      const body = JSON.stringify({ events: batch });
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
      const sent = new Set(batch.map((e) => e.eventId));
      rest = rest.filter((e) => !sent.has(e.eventId));
    }
  }
}
