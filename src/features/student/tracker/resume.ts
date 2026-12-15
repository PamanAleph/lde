import type { ClientEvent } from "@/shared/events";
import type { SessionResume } from "../types";

export type Resumed = Extract<SessionResume, { ended: false }>;

export type ResumePlan = {
  /** Nothing was ever emitted for this session: start it with session_start. */
  fresh: boolean;
  nextSeq: number;
  /** Clock value to continue from, before the wall-clock gap. Includes time on screen up to the page close. */
  baseMono: number;
  /** Time the page was away, in ms. 0 when nobody knows when the last event happened. */
  gapMs: number;
  /** Answers still waiting in IndexedDB, which the server cannot know yet. */
  answeredIds: string[];
  /** The last question shown among the unsent events, newer than anything the server saw. */
  lastShownId: string | null;
};

/**
 * Where a reloaded session continues. `stored` are the unsent events of this session from IndexedDB,
 * `lastClock` the wall time and session clock when any tab of this browser last emitted or closed (localStorage).
 * The server only knows what was delivered, so unsent events can be ahead of it.
 */
const questionOf = (e: { payload: unknown }) => (e.payload as { questionId: string }).questionId;

export function planResume(input: {
  lastSeq: number;
  lastMonoMs: number;
  stored: Pick<ClientEvent, "seq" | "monoMs" | "clientTs" | "type" | "payload">[];
  lastClock: { wall: number; mono: number } | null;
  nowMs: number;
}): ResumePlan {
  const { stored } = input;
  const walls = stored.map((e) => Date.parse(e.clientTs)).filter(Number.isFinite);
  if (input.lastClock) walls.push(input.lastClock.wall);
  const bySeq = [...stored].sort((a, b) => a.seq - b.seq);
  const shown = bySeq.filter((e) => e.type === "question_shown" || e.type === "question_revisited").at(-1);
  const lastWall = walls.length ? Math.max(...walls) : null;
  return {
    fresh: input.lastSeq === 0 && stored.length === 0,
    nextSeq: Math.max(input.lastSeq, ...stored.map((e) => e.seq)) + 1,
    baseMono: Math.max(input.lastMonoMs, input.lastClock?.mono ?? 0, ...stored.map((e) => e.monoMs ?? 0)),
    gapMs: lastWall === null ? 0 : Math.max(0, input.nowMs - lastWall),
    answeredIds: bySeq.flatMap((e) => (e.type === "answer_submitted" ? [questionOf(e)] : [])),
    lastShownId: shown ? questionOf(shown) : null,
  };
}

export type Landing =
  | { kind: "ended"; to: string }
  | { kind: "run"; resume: Resumed }
  | { kind: "error"; message: string };

/** What the session screen does with the answer of getSessionResume. */
export function landing(
  sessionId: string,
  result: { ok: true; data: SessionResume } | { ok: false; error: { message: string } },
): Landing {
  if (!result.ok) return { kind: "error", message: result.error.message };
  if (result.data.ended) return { kind: "ended", to: `/student/sessions/${sessionId}` };
  return { kind: "run", resume: result.data };
}
