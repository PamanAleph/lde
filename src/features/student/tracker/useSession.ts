"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { EndReason } from "@/shared/domain";
import type { SessionView } from "../types";
import { emptyState, EventTracker, FLUSH_MS } from "./tracker";

/** State and event emission for one practice session. All 10 event types are emitted here. */
export function useSession(view: SessionView) {
  const router = useRouter();
  const [tracker] = useState(
    () => new EventTracker({ sessionId: view.sessionId, studentId: view.studentId, nextSeq: view.nextSeq }),
  );
  const log = useSyncExternalStore(tracker.subscribe, tracker.getState, () => emptyState);

  const firstOpen = Math.max(0, view.questions.findIndex((q) => !view.answeredIds.includes(q.questionId)));
  const [index, setIndex] = useState(firstOpen);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [answered, setAnswered] = useState<string[]>(view.answeredIds);
  const [hints, setHints] = useState<string[]>([]);
  const [started, setStarted] = useState(false);
  const [ending, setEnding] = useState<EndReason | null>(null);
  const [sendFailed, setSendFailed] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  const indexRef = useRef(firstOpen);
  const picksRef = useRef<Record<string, string>>({});
  const countsRef = useRef<Record<string, number>>({});
  const seenRef = useRef(new Set<string>(view.answeredIds));
  const awayRef = useRef<number | null>(null);
  const endedRef = useRef(false);
  const closedRef = useRef(false);
  const startedRef = useRef(false);
  const leaveTimer = useRef<number | undefined>(undefined);

  const question = view.questions[index]!;

  const show = useCallback(
    (next: number) => {
      const q = view.questions[next];
      if (!q) return;
      if (seenRef.current.has(q.questionId)) tracker.emit("question_revisited", { questionId: q.questionId });
      seenRef.current.add(q.questionId);
      tracker.emit("question_shown", {
        questionId: q.questionId,
        questionVersion: q.version,
        optionOrder: q.options.map((o) => o.id),
        position: q.position,
      });
      indexRef.current = next;
      setIndex(next);
    },
    [tracker, view.questions],
  );

  const deliver = useCallback(
    async (reason: EndReason) => {
      setSendFailed(false);
      if (!(await tracker.flushAll())) {
        setSendFailed(true);
        return;
      }
      const feedback = `/student/sessions/${view.sessionId}`;
      if (closedRef.current) router.replace(feedback);
      else router.push(reason === "ditinggalkan" ? "/student" : feedback);
    },
    [tracker, router, view.sessionId],
  );

  /** The session was closed by leaving the page: send what is left and show the result, never resume. */
  const leave = useCallback(() => {
    endedRef.current = true;
    closedRef.current = true;
    setEnding("ditinggalkan");
    void deliver("ditinggalkan");
  }, [deliver]);

  // Restore the buffer first so seq continues correctly, then session_start and the first question.
  useEffect(() => {
    void tracker.init().then((status) => {
      if (startedRef.current || endedRef.current) return;
      if (status === "ended") return leave();
      startedRef.current = true;
      if (status === "fresh") {
        tracker.emit("session_start", { examId: view.examId, mode: view.mode, timeLimitSec: view.timeLimitSec });
      }
      show(indexRef.current);
      setStarted(true);
      void tracker.flush();
    });
  }, [tracker, view, show, leave]);

  const close = useCallback(
    (reason: EndReason) => {
      if (endedRef.current || !startedRef.current) return false;
      endedRef.current = true;
      tracker.emit("session_end", { reason });
      return true;
    },
    [tracker],
  );

  const end = useCallback(
    (reason: EndReason) => {
      if (!close(reason)) return;
      setEnding(reason);
      void deliver(reason);
    },
    [close, deliver],
  );

  useEffect(() => {
    const flushTimer = window.setInterval(() => void tracker.flush(), FLUSH_MS);
    const deadline = Date.parse(view.startedAt) + view.timeLimitSec * 1000;
    const clock = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) end("waktu_habis");
    }, 500);

    const lost = () => {
      const q = view.questions[indexRef.current];
      if (awayRef.current !== null || endedRef.current || !startedRef.current || !q) return;
      awayRef.current = performance.now();
      tracker.emit("focus_lost", { questionId: q.questionId });
    };
    const regained = () => {
      const q = view.questions[indexRef.current];
      if (awayRef.current === null || endedRef.current || !q) return;
      const awayMs = Math.max(0, performance.now() - awayRef.current);
      awayRef.current = null;
      tracker.emit("focus_regained", { questionId: q.questionId, awayMs });
    };
    const visibility = () => (document.visibilityState === "hidden" ? lost() : regained());
    const hide = () => {
      close("ditinggalkan");
      tracker.beacon();
    };
    // Restored from the back/forward cache: pagehide already closed the session.
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted && endedRef.current) leave();
    };

    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", lost);
    window.addEventListener("focus", regained);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restored);
    return () => {
      window.clearInterval(flushTimer);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", lost);
      window.removeEventListener("focus", regained);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restored);
    };
  }, [tracker, view, close, end, leave]);

  // Client-side navigation away (no pagehide). Deferred so a Strict Mode remount can cancel it.
  useEffect(() => {
    window.clearTimeout(leaveTimer.current);
    return () => {
      leaveTimer.current = window.setTimeout(() => {
        if (close("ditinggalkan")) void tracker.flushAll();
      }, 0);
    };
  }, [close, tracker]);

  const locked = !started || ending !== null;
  const submitted = answered.includes(question.questionId);

  function select(optionId: string) {
    if (locked || submitted) return;
    const questionId = question.questionId;
    const selectionIndex = (countsRef.current[questionId] ?? 0) + 1;
    countsRef.current[questionId] = selectionIndex;
    picksRef.current[questionId] = optionId;
    setPicks({ ...picksRef.current });
    tracker.emit("option_selected", {
      questionId,
      optionId,
      displayIndex: question.options.findIndex((o) => o.id === optionId),
      selectionIndex,
    });
  }

  /** A click on the already-selected card: RadioCards reports no change, but every click is an event. */
  function reselect(optionIndex: number) {
    const id = question.options[optionIndex]?.id;
    if (id && picksRef.current[question.questionId] === id) select(id);
  }

  function submit() {
    const optionId = picksRef.current[question.questionId];
    if (locked || submitted || !optionId) return;
    tracker.emit("answer_submitted", { questionId: question.questionId, optionId });
    setAnswered((a) => [...a, question.questionId]);
  }

  function openHint() {
    if (locked || hints.includes(question.questionId)) return;
    tracker.emit("help_opened", { questionId: question.questionId, helpType: "petunjuk" });
    setHints((h) => [...h, question.questionId]);
  }

  /** The next unanswered question after this one, wrapping around. */
  function nextOpen() {
    const total = view.questions.length;
    for (let step = 1; step < total; step++) {
      const i = (index + step) % total;
      if (!answered.includes(view.questions[i]!.questionId)) return i;
    }
    return null;
  }

  function skip() {
    if (locked || submitted) return;
    tracker.emit("question_skipped", { questionId: question.questionId });
    const next = nextOpen();
    if (next !== null) show(next);
  }

  return {
    log,
    question,
    index,
    answered,
    selected: picks[question.questionId] ?? null,
    submitted,
    hintOpen: hints.includes(question.questionId),
    locked,
    ending,
    sendFailed,
    remaining,
    next: nextOpen(),
    select,
    reselect,
    submit,
    openHint,
    skip,
    goTo: (i: number) => {
      if (!locked && i !== index) show(i);
    },
    finish: () => end("selesai"),
    exit: () => end("ditinggalkan"),
    retry: () => {
      if (ending) void deliver(ending);
    },
  };
}
