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

// IndexedDB writes may not commit while the page is closing and a beacon gives no receipt, so session_end is
// also written synchronously here: a reload must not resume a session that was already closed.
const END_KEY = "lde-ended:";

export function saveEndMarker(event: ClientEvent) {
  try {
    sessionStorage.setItem(END_KEY + event.sessionId, JSON.stringify(event));
  } catch {}
}

export function loadEndMarker(sessionId: string): ClientEvent | null {
  try {
    return JSON.parse(sessionStorage.getItem(END_KEY + sessionId) ?? "null") as ClientEvent | null;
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
