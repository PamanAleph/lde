import type { ClientEvent } from "@/shared/events";

// IndexedDB copy of the unsent buffer. Every call swallows errors: the memory
// buffer keeps working when storage is unavailable (private mode, quota).

const DB = "lde-tracker";
const STORE = "events";

let opening: Promise<IDBDatabase> | null = null;

function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "eventId" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function run(mode: IDBTransactionMode, work: (store: IDBObjectStore) => void) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Wall time and session clock of this browser's last emit or pagehide, per session. Written synchronously so
// it survives a closing page, and per browser (not per tab) so a reload in a new tab knows how long the
// student was away and how long the question had been on screen before that.
const CLOCK_KEY = "lde-clock:";

export type LastClock = { wall: number; mono: number };

export function saveLastClock(sessionId: string, clock: LastClock) {
  try {
    localStorage.setItem(CLOCK_KEY + sessionId, JSON.stringify(clock));
  } catch {}
}

export function loadLastClock(sessionId: string): LastClock | null {
  try {
    const clock = JSON.parse(localStorage.getItem(CLOCK_KEY + sessionId) ?? "null") as Partial<LastClock> | null;
    return clock && Number.isFinite(clock.wall) && Number.isFinite(clock.mono) ? (clock as LastClock) : null;
  } catch {
    return null;
  }
}

export async function saveEvent(event: ClientEvent) {
  try {
    await run("readwrite", (store) => store.put(event));
  } catch {}
}

export async function removeEvents(ids: string[]) {
  try {
    await run("readwrite", (store) => ids.forEach((id) => store.delete(id)));
  } catch {}
}

export async function loadEvents(): Promise<ClientEvent[]> {
  try {
    let request: IDBRequest<ClientEvent[]> | undefined;
    await run("readonly", (store) => {
      request = store.getAll() as IDBRequest<ClientEvent[]>;
    });
    return request?.result ?? [];
  } catch {
    return [];
  }
}
