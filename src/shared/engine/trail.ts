import type { StoredEvent } from "./types";

export type AnswerRecord = {
  questionId: string;
  questionVersion: number;
  optionOrder: string[];
  position: number;
  optionId: string;
  displayIndex: number;
  isCorrect: boolean;
  /** Before the disrupted cut. */
  activeSec: number;
  changes: number;
  selections: { atSec: number; optionId: string; displayIndex: number }[];
  submittedAtSec: number;
  helpAtSec: number[];
  answeredAt: string;
};

type State = {
  questionId: string;
  questionVersion: number;
  optionOrder: string[];
  position: number;
  selections: AnswerRecord["selections"];
  helpAtSec: number[];
  shownMono: number;
  onScreenSince: number | null;
  onScreenMs: number;
  awayMs: number;
  submitted: { optionId: string; isCorrect: boolean; mono: number; at: string } | null;
};

/** Per-answer facts from the events of one session, in position order. Answered questions only. */
export function extractTrail(events: StoredEvent[]): AnswerRecord[] {
  const states = new Map<string, State>();
  let current: State | null = null;

  const leave = (mono: number) => {
    if (current && current.onScreenSince !== null) {
      current.onScreenMs += mono - current.onScreenSince;
      current.onScreenSince = null;
    }
    current = null;
  };

  for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
    if (e.type === "session_start" || e.type === "session_end") continue;
    const qid = e.payload.questionId;
    let state = states.get(qid);

    if (e.type === "question_shown" && !state) {
      state = {
        questionId: qid,
        questionVersion: e.payload.questionVersion,
        optionOrder: e.payload.optionOrder,
        position: e.payload.position,
        selections: [],
        helpAtSec: [],
        shownMono: e.monoMs,
        onScreenSince: null,
        onScreenMs: 0,
        awayMs: 0,
        submitted: null,
      };
      states.set(qid, state);
    }
    if (!state) continue;
    // The answer is frozen at its first submit. Looking back at it only takes another question off screen.
    if (state.submitted) {
      if (e.type === "question_shown" || e.type === "question_revisited") leave(e.monoMs);
      continue;
    }
    const atSec = Math.max(0, (e.monoMs - state.shownMono) / 1000);

    if (e.type === "question_shown" || e.type === "question_revisited") {
      if (current !== state) {
        leave(e.monoMs);
        state.onScreenSince = e.monoMs;
        current = state;
      }
    } else if (e.type === "question_skipped") {
      if (current === state) leave(e.monoMs);
    } else if (e.type === "option_selected") {
      state.selections.push({ atSec, optionId: e.payload.optionId, displayIndex: e.payload.displayIndex });
    } else if (e.type === "answer_submitted") {
      if (current === state) leave(e.monoMs);
      state.submitted = {
        optionId: e.payload.optionId,
        isCorrect: e.payload.isCorrect,
        mono: e.monoMs,
        at: e.serverTs,
      };
    } else if (e.type === "focus_regained") {
      state.awayMs += e.payload.awayMs;
    } else if (e.type === "help_opened") {
      state.helpAtSec.push(atSec);
    }
  }

  const out: AnswerRecord[] = [];
  for (const s of states.values()) {
    const done = s.submitted;
    if (!done) continue;
    let changes = 0;
    for (let i = 1; i < s.selections.length; i++) {
      if (s.selections[i].optionId !== s.selections[i - 1].optionId) changes++;
    }
    out.push({
      questionId: s.questionId,
      questionVersion: s.questionVersion,
      optionOrder: s.optionOrder,
      position: s.position,
      optionId: done.optionId,
      displayIndex: s.optionOrder.indexOf(done.optionId),
      isCorrect: done.isCorrect,
      activeSec: Math.max(0, s.onScreenMs - s.awayMs) / 1000,
      changes,
      selections: s.selections,
      submittedAtSec: Math.max(0, (done.mono - s.shownMono) / 1000),
      helpAtSec: s.helpAtSec,
      answeredAt: done.at,
    });
  }
  return out.sort((a, b) => a.position - b.position);
}
