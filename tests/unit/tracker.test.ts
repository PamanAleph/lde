import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadEvents, loadLastWall, removeEvents } from "@/features/student/tracker/storage";
import { landing, planResume } from "@/features/student/tracker/resume";
import { EventTracker } from "@/features/student/tracker/tracker";
import type { ClientEvent } from "@/shared/events";

vi.mock("@/features/student/tracker/storage", () => ({
  loadEvents: vi.fn(),
  loadLastWall: vi.fn(),
  saveLastWall: vi.fn(),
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
  const t = new EventTracker({ sessionId: "new", studentId: "student", lastSeq: 0, lastMonoMs: 0 });
  await t.init();
  t.emit("focus_lost", {} as never);
  return t;
}

beforeEach(() => {
  sent.length = 0;
  vi.mocked(loadEvents).mockResolvedValue([stale]);
  vi.mocked(removeEvents).mockReset();
  vi.mocked(loadLastWall).mockReturnValue(null);
});
afterEach(() => vi.unstubAllGlobals());

const own = (seq: number, monoMs: number, clientTs: string) =>
  ({ ...stale, eventId: "own-" + seq, sessionId: "new", seq, monoMs, clientTs }) as unknown as ClientEvent;

describe("planResume", () => {
  const base = { lastSeq: 0, lastMonoMs: 0, stored: [], lastWallMs: null, nowMs: 100_000 };

  it("starts a session nobody has written to", () => {
    expect(planResume(base)).toMatchObject({ fresh: true, nextSeq: 1, baseMono: 0, gapMs: 0 });
  });

  it("continues after the server's last seq and mono", () => {
    expect(planResume({ ...base, lastSeq: 12, lastMonoMs: 40_000, lastWallMs: 70_000 })).toMatchObject({
      fresh: false,
      nextSeq: 13,
      baseMono: 40_000,
      gapMs: 30_000,
    });
  });

  it("goes past unsent events the server has not seen", () => {
    const stored = [own(15, 52_000, new Date(90_000).toISOString()), own(14, 51_000, new Date(80_000).toISOString())];
    expect(planResume({ ...base, lastSeq: 12, lastMonoMs: 40_000, stored, lastWallMs: 85_000 })).toMatchObject({
      fresh: false,
      nextSeq: 16,
      baseMono: 52_000,
      gapMs: 10_000,
    });
  });

  it("keeps answers and the shown question that only IndexedDB has", () => {
    const ev = (seq: number, type: string, questionId: string) =>
      ({ seq, monoMs: seq, clientTs: new Date(90_000).toISOString(), type, payload: { questionId } }) as never;
    const stored = [ev(9, "answer_submitted", "q1"), ev(10, "question_shown", "q2"), ev(8, "question_shown", "q1")];
    expect(planResume({ ...base, lastSeq: 7, stored })).toMatchObject({ answeredIds: ["q1"], lastShownId: "q2" });
  });

  it("uses no gap when nobody knows when the last event happened", () => {
    expect(planResume({ ...base, lastSeq: 3, lastMonoMs: 9000 }).gapMs).toBe(0);
  });

  it("never reports a negative gap", () => {
    expect(planResume({ ...base, lastSeq: 3, lastWallMs: 200_000 }).gapMs).toBe(0);
  });
});

describe("landing", () => {
  const running = { ended: false, sessionId: "s", questions: [], answeredIds: [], currentIndex: 0, lastSeq: 0, lastMonoMs: 0, secondsLeft: 60, serverNow: "" };

  it("sends an ended or timed out session to its feedback", () => {
    expect(landing("s1", { ok: true, data: { ended: true, reason: "waktu_habis" } })).toEqual({
      kind: "ended",
      to: "/student/sessions/s1",
    });
  });

  it("runs an open session and reports a refusal", () => {
    expect(landing("s", { ok: true, data: running as never }).kind).toBe("run");
    expect(landing("s", { ok: false, error: { message: "Data tidak ditemukan" } })).toEqual({
      kind: "error",
      message: "Data tidak ditemukan",
    });
  });
});

describe("tracker after a reload", () => {
  afterEach(() => vi.useRealTimers());

  it("continues seq and a clock that contains the time away, then reports it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:01:00.000Z"));
    vi.mocked(loadEvents).mockResolvedValue([own(7, 21_000, "2026-01-01T00:00:50.000Z")]);
    const t = new EventTracker({ sessionId: "new", studentId: "student", lastSeq: 5, lastMonoMs: 20_000 });
    const plan = await t.init();
    expect(plan).toMatchObject({ fresh: false, nextSeq: 8, baseMono: 21_000, gapMs: 10_000 });

    t.emit("focus_lost", {} as never);
    t.emit("focus_regained", { awayMs: plan.gapMs } as never);
    const [lost, regained] = t.getState().log.filter((e) => e.seq >= 8).reverse();
    expect([lost!.seq, regained!.seq]).toEqual([8, 9]);
    // 21 s of session clock plus the 10 s gap, plus the few ms this test needs.
    expect(lost!.monoMs).toBeGreaterThanOrEqual(31_000);
    expect(lost!.monoMs).toBeLessThan(31_500);
    expect(regained!.monoMs).toBeGreaterThanOrEqual(lost!.monoMs);
  });

  it("flushes the resumed session's unsent events before leftovers", async () => {
    server(() => 200);
    vi.mocked(loadEvents).mockResolvedValue([stale, own(7, 21_000, "2026-01-01T00:00:50.000Z")]);
    const t = new EventTracker({ sessionId: "new", studentId: "student", lastSeq: 5, lastMonoMs: 20_000 });
    await t.init();
    await t.flush();
    await t.flush();
    expect(sent).toEqual([["new"], ["old"]]);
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
