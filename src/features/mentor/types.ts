import type { Confidence, Segment, SignalKind, Verdict } from "@/shared/domain";

export type SignalCard = {
  id: string;
  studentId: string;
  studentName: string;
  topicId: string;
  topicName: string;
  kind: SignalKind;
  finding: string;
  evidence: string;
  action: string;
  howToCheck: string;
  confidence: Confidence;
  priority: number;
  isGuest: boolean;
  live: boolean;
  updatedAt: string;
  response: { text: string; createdAt: string } | null;
  decision: { verdict: Verdict; note: string | null; at: string } | null;
};

export type MentorQueue = {
  now: string;
  cards: SignalCard[];
  decidedToday: SignalCard[];
  dailyCap: number;
  insufficient: { studentId: string; name: string; topicName: string; answers: number }[];
  /** Productive D2. */
  noSignalNotes: { studentId: string; name: string; text: string }[];
  topics: { id: string; name: string }[];
  compareIds: [string, string];
};

export type FeedResponse = { now: string; changed: boolean; queue: MentorQueue | null; newIds: string[] };

export type AnswerTrail = {
  answerId: string;
  position: number;
  questionId: string;
  questionText: string;
  isCorrect: boolean;
  chosen: string;
  correct: string;
  activeSec: number;
  changes: number;
  disrupted: boolean;
  misconceptionCode: string | null;
  selections: { atSec: number; optionText: string; displayIndex: number }[];
  submittedAtSec: number;
  helpAtSec: number[];
};

export type SessionTrail = { sessionId: string; examTitle: string; endedAt: string; answers: AnswerTrail[] };

export type SignalDetail = {
  card: SignalCard;
  segment: Segment;
  spt: number | null;
  ruleLabel: string;
  ruleVersionId: string;
  evidence: (AnswerTrail & { sessionId: string; endedAt: string })[];
  explain: {
    checks: { label: string; value: string; threshold: string; met: boolean }[];
    spt: {
      a: number;
      k: number;
      s: number;
      p: number;
      b: number;
      weights: number[];
      value: number;
      answers: number;
    };
    nEff: number;
    sessions: number;
    priority: { weight: number; gap: number; fConfidence: number; fUrgency: number; value: number };
  };
};

export type StudentDetail = {
  studentId: string;
  name: string;
  sessionCount: number;
  answerCount: number;
  lastAt: string | null;
  trend: { topicId: string; name: string; points: { sessionId: string; at: string; spt: number }[] }[];
  sessions: SessionTrail[];
  signals: SignalCard[];
  history: { kind: SignalKind; topicName: string; verdict: Verdict; note: string | null; at: string }[];
};

export type ClassMap = {
  columns: { subtopicId: string; name: string; topicName: string }[];
  rows: { studentId: string; name: string; cells: { segment: Segment; flags: SignalKind[] }[] }[];
};

export type Group = {
  topicId: string;
  topicName: string;
  code: string;
  label: string;
  example: string;
  wrongAnswers: number;
  members: { studentId: string; name: string }[];
  activity: string;
  howToCheck: string;
  done: boolean;
};

export type FamilyIndexRow = { studentId: string; name: string; status: "none" | "approved" | "read" };

export type FamilyDraft = {
  studentId: string;
  studentName: string;
  guardianName: string;
  weekOf: string;
  draft: string;
  sources: string[];
  approved: { text: string; url: string; expiresAt: string; readAt: string | null } | null;
};
