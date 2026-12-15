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

// When this browser last emitted for a session. Written synchronously so it survives a closing page, and
// kept per browser (not per tab) so a reload in a new tab still knows how long the student was away.
const WALL_KEY = "lde-last-event:";

export function saveLastWall(sessionId: string, ms: number) {
  try {
    localStorage.setItem(WALL_KEY + sessionId, String(ms));
  } catch {}
}

export function loadLastWall(sessionId: string): number | null {
  try {
    const raw = localStorage.getItem(WALL_KEY + sessionId);
    return raw === null ? null : Number(raw);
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
