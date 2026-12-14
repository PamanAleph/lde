import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadEndMarker, loadEvents, removeEvents } from "@/features/student/tracker/storage";
import { EventTracker } from "@/features/student/tracker/tracker";
import type { ClientEvent } from "@/shared/events";

vi.mock("@/features/student/tracker/storage", () => ({
  loadEvents: vi.fn(),
  loadEndMarker: vi.fn(),
  saveEndMarker: vi.fn(),
  saveEvent: vi.fn(),
  removeEvents: vi.fn(),
}));

const stale = {
  eventId: "stale-1",
  sessionId: "old",
  studentId: "student",
  type: "focus_lost",
  payload: {},
  seq: 4,
  clientTs: "2026-01-01T00:00:00.000Z",
  appVersion: "0.1.0",
} as unknown as ClientEvent;

const sent: string[][] = [];

function server(status: (sessionId: string) => number) {
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const { events } = JSON.parse(init.body) as { events: ClientEvent[] };
    sent.push([...new Set(events.map((e) => e.sessionId))]);
    const code = status(events[0]!.sessionId);
    return new Response("{}", { status: code });
  });
}

async function tracker() {
  const t = new EventTracker({ sessionId: "new", studentId: "student", nextSeq: 1 });
  await t.init();
  t.emit("focus_lost", {} as never);
  return t;
}

beforeEach(() => {
  sent.length = 0;
  vi.mocked(loadEvents).mockResolvedValue([stale]);
  vi.mocked(removeEvents).mockReset();
  vi.mocked(loadEndMarker).mockReturnValue(null);
});
afterEach(() => vi.unstubAllGlobals());

describe("tracker after the session was closed", () => {
  const end = { ...stale, eventId: "end-1", sessionId: "new", type: "session_end" } as unknown as ClientEvent;
  const make = () => new EventTracker({ sessionId: "new", studentId: "student", nextSeq: 1 });

  it("does not resume when session_end is still buffered", async () => {
    vi.mocked(loadEvents).mockResolvedValue([end]);
    expect(await make().init()).toBe("ended");
  });

  it("resends a session_end that only the marker kept", async () => {
    server(() => 200);
    vi.mocked(loadEvents).mockResolvedValue([]);
    vi.mocked(loadEndMarker).mockReturnValue(end);
    const t = make();
    expect(await t.init()).toBe("ended");
    expect(await t.flushAll()).toBe(true);
    expect(sent).toEqual([["new"]]);
  });
});

describe("tracker with leftovers from an earlier session", () => {
  it("sends one session per batch, current session first", async () => {
    server(() => 200);
    const t = await tracker();
    await t.flush();
    await t.flush();
    expect(sent).toEqual([["new"], ["old"]]);
  });

  it.each([400, 403])("forgets a stale session refused with %i and reports no error", async (code) => {
    server((id) => (id === "old" ? code : 200));
    const t = await tracker();
    expect(await t.flushAll()).toBe(true);
    expect(await t.flush()).toBe(true);
    expect(removeEvents).toHaveBeenCalledWith(["stale-1"]);
    expect(t.getState()).toMatchObject({ queued: 0, error: null });
  });

  it("keeps the stored copy when the current session is refused", async () => {
    server(() => 403);
    const t = await tracker();
    expect(await t.flushAll()).toBe(false);
    expect(removeEvents).not.toHaveBeenCalled();
  });
});
