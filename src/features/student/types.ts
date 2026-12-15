import type { EndReason, Segment } from "@/shared/domain";
import type { EventType } from "@/shared/events";

export type ResponseReason = "tidak_menebak" | "salah_klik" | "label_tidak_tepat" | "lainnya";

export type TopicMap = {
  topicId: string;
  name: string;
  subtopics: { id: string; name: string; segment: Segment }[];
}[];

/** Max 2 examples, ended sessions only. */
export type TopError = {
  code: string;
  label: string;
  explanation: string;
  count: number;
  examples: { questionText: string; chosen: string; correct: string }[];
} | null;

export type StudentHome = {
  name: string;
  isGuest: boolean;
  next: { examId: string; title: string; reason: string } | null;
  lastSessionId: string | null;
  exams: { examId: string; title: string; questionCount: number; timeLimitSec: number; timesDone: number }[];
  topicMap: TopicMap;
  /** 4 weeks. */
  trend: { topicId: string; name: string; points: { week: string; spt: number }[] }[];
  topError: TopError;
};

export type SessionView = {
  sessionId: string;
  studentId: string;
  examId: string;
  title: string;
  mode: "latihan";
  timeLimitSec: number;
  startedAt: string;
  endedAt: string | null;
  nextSeq: number;
  questions: {
    questionId: string;
    version: number;
    position: number;
    text: string;
    hint: string;
    /** Already in display order. */
    options: { id: string; text: string }[];
  }[];
  answeredIds: string[];
};

/** Where to pick a session up after a reload. No answer keys. */
export type SessionResume =
  | {
      ended: false;
      sessionId: string;
      questions: SessionView["questions"];
      answeredIds: string[];
      /** Index in `questions`: the last question shown, or the next unanswered one when that is answered. */
      currentIndex: number;
      lastSeq: number;
      lastMonoMs: number;
      /** Server clock: deadline minus now, never paused. */
      secondsLeft: number;
      serverNow: string;
    }
  | { ended: true; reason: EndReason };

export type SessionResult = {
  sessionId: string;
  title: string;
  endedAt: string;
  endReason: EndReason;
  durationSec: number;
  correct: number;
  total: number;
  answers: { position: number; isCorrect: boolean | null; activeSec: number | null }[];
  feedback: [good: string, improve: string, next: string];
  topError: TopError;
  topicMap: TopicMap;
  retryExamId: string;
};

export type MyData = {
  pseudonym: string;
  eventCounts: { type: EventType; count: number }[];
  sessions: {
    sessionId: string;
    endedAt: string | null;
    examTitle: string;
    durationSec: number | null;
    endReason: EndReason | null;
    events: number;
  }[];
  visibility: { who: string; what: string }[];
  labels: {
    flagId: string;
    topicName: string;
    text: string;
    basis: string;
    response: { text: string; createdAt: string } | null;
  }[];
};
