"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { EndReason } from "@/shared/domain";
import type { SessionView } from "../types";
import type { Resumed } from "./resume";
import { emptyState, EventTracker, FLUSH_MS } from "./tracker";

/** State and event emission for one practice session, continued from `resume`. All 10 event types are emitted here. */
export function useSession(view: SessionView, resume: Resumed) {
  const router = useRouter();
  const { questions } = resume;
  const [tracker] = useState(
    () =>
      new EventTracker({
        sessionId: view.sessionId,
        studentId: view.studentId,
        lastSeq: resume.lastSeq,
        lastMonoMs: resume.lastMonoMs,
      }),
  );
  const log = useSyncExternalStore(tracker.subscribe, tracker.getState, () => emptyState);

  const [index, setIndex] = useState(resume.currentIndex);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [answered, setAnswered] = useState<string[]>(resume.answeredIds);
  const [hints, setHints] = useState<string[]>([]);
  const [started, setStarted] = useState(false);
  const [ending, setEnding] = useState<EndReason | null>(null);
  const [sendFailed, setSendFailed] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(resume.secondsLeft);
  const [elsewhere, setElsewhere] = useState(false);
  const [saved, setSaved] = useState("");

  const indexRef = useRef(resume.currentIndex);
  // Server time left, counted down on the local monotonic clock so a changed system clock does not move it.
  const endAtRef = useRef(0);
  const picksRef = useRef<Record<string, string>>({});
  const countsRef = useRef<Record<string, number>>({});
  const seenRef = useRef(new Set<string>(resume.answeredIds));
  const awayRef = useRef<number | null>(null);
  const endedRef = useRef(false);
  const startedRef = useRef(false);
  const elsewhereRef = useRef(false);
  const tabId = useRef("");

  const question = questions[index]!;

  const show = useCallback(
    (next: number) => {
      const q = questions[next];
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
    [tracker, questions],
  );

  // Restore the buffer first so seq and the clock continue correctly. A reload is not the end of the session:
  // the time away is reported as focus_lost then focus_regained, and the clock already contains that time.
  useEffect(() => {
    void tracker.init().then((plan) => {
      if (startedRef.current || endedRef.current) return;
      startedRef.current = true;
      // Unsent events are newer than the server's view: keep their answers and the question they were on.
      const done = [...new Set([...resume.answeredIds, ...plan.answeredIds])];
      plan.answeredIds.forEach((id) => seenRef.current.add(id));
      let at = indexRef.current;
      if (plan.lastShownId) {
        const shown = questions.findIndex((x) => x.questionId === plan.lastShownId);
        if (shown >= 0) at = shown;
      }
      if (done.includes(questions[at]!.questionId)) {
        const open = questions.findIndex((x, i) => i > at && !done.includes(x.questionId));
        if (open >= 0) at = open;
      }
      indexRef.current = at;
      setAnswered(done);
      const q = questions[at]!;
      if (plan.fresh) {
        tracker.emit("session_start", { examId: view.examId, mode: view.mode, timeLimitSec: view.timeLimitSec });
      } else {
        tracker.emit("focus_lost", { questionId: q.questionId });
        tracker.emit("focus_regained", { questionId: q.questionId, awayMs: plan.gapMs });
      }
      show(indexRef.current);
      setStarted(true);
      void tracker.flush();
    });
  }, [tracker, view, questions, resume.answeredIds, show]);

  const close = useCallback(
    (reason: EndReason) => {
      if (endedRef.current || !startedRef.current || elsewhereRef.current) return false;
      endedRef.current = true;
      tracker.emit("session_end", { reason });
      return true;
    },
    [tracker],
  );

  const deliver = useCallback(
    async (reason: EndReason) => {
      setSendFailed(false);
      if (!(await tracker.flushAll())) {
        setSendFailed(true);
        return;
      }
      router.push(reason === "ditinggalkan" ? "/student" : `/student/sessions/${view.sessionId}`);
    },
    [tracker, router, view.sessionId],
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
    endAtRef.current = performance.now() + resume.secondsLeft * 1000;
  }, [resume.secondsLeft]);

  useEffect(() => {
    const flushTimer = window.setInterval(() => void tracker.flush(), FLUSH_MS);
    const clock = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endAtRef.current - performance.now()) / 1000));
      setRemaining(left);
      if (left === 0) end("waktu_habis");
    }, 500);

    const lost = () => {
      const q = questions[indexRef.current];
      if (awayRef.current !== null || endedRef.current || !startedRef.current || !q) return;
      awayRef.current = performance.now();
      tracker.emit("focus_lost", { questionId: q.questionId });
    };
    const regained = () => {
      const q = questions[indexRef.current];
      if (awayRef.current === null || endedRef.current || !q) return;
      const awayMs = Math.max(0, performance.now() - awayRef.current);
      awayRef.current = null;
      tracker.emit("focus_regained", { questionId: q.questionId, awayMs });
    };
    const visibility = () => (document.visibilityState === "hidden" ? lost() : regained());
    // Closing or reloading only flushes. The session stays open and is resumed on the next load.
    const hide = () => tracker.beacon();

    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", lost);
    window.addEventListener("focus", regained);
    window.addEventListener("pagehide", hide);
    return () => {
      window.clearInterval(flushTimer);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", lost);
      window.removeEventListener("focus", regained);
      window.removeEventListener("pagehide", hide);
    };
  }, [tracker, questions, end]);

  // One tab drives a session. A second tab claims it and this one stops, so two tabs never write the same seq.
  useEffect(() => {
    const key = `lde-owner:${view.sessionId}`;
    tabId.current = crypto.randomUUID();
    try {
      localStorage.setItem(key, tabId.current);
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue || e.newValue === tabId.current) return;
      elsewhereRef.current = true;
      setElsewhere(true);
      void tracker.flush();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [tracker, view.sessionId]);

  // Client-side navigation away (back button) leaves the session open, like a reload.
  useEffect(() => () => void tracker.flushAll(), [tracker]);

  const locked = !started || ending !== null || elsewhere;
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
    const done = [...answered, question.questionId];
    setAnswered(done);
    setSaved(`Jawaban tersimpan, ${done.length} dari ${questions.length} soal`);
    // Straight on to the next unanswered question after this one, wrapping around. None left: stay here.
    const open = questions.findIndex((q, i) => i > index && !done.includes(q.questionId));
    const next = open >= 0 ? open : questions.findIndex((q) => !done.includes(q.questionId));
    if (next >= 0) show(next);
  }

  function openHint() {
    if (locked || hints.includes(question.questionId)) return;
    tracker.emit("help_opened", { questionId: question.questionId, helpType: "petunjuk" });
    setHints((h) => [...h, question.questionId]);
  }

  /** The next unanswered question after this one, wrapping around. */
  function nextOpen() {
    const total = questions.length;
    for (let step = 1; step < total; step++) {
      const i = (index + step) % total;
      if (!answered.includes(questions[i]!.questionId)) return i;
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
    questions,
    question,
    index,
    answered,
    selected: picks[question.questionId] ?? null,
    submitted,
    hintOpen: hints.includes(question.questionId),
    locked,
    elsewhere,
    ending,
    sendFailed,
    remaining,
    saved,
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
