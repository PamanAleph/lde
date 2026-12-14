import type { RuleConfig } from "@/shared/config";
import type { Confidence, D5Code, FlagKind, QuestionStatus, Segment, SignalKind } from "@/shared/domain";
import type { StoredEvent } from "@/shared/events";

export type { StoredEvent };

export type EngineConfig = { ruleVersionId: string; rules: RuleConfig };

export type EngineOption = {
  id: string;
  isCorrect: boolean;
  misconception: { id: string; code: string; label: string } | null;
};

export type EngineQuestion = {
  id: string;
  version: number;
  subtopicId: string;
  topicId: string;
  topicName: string;
  topicWeight: number;
  difficulty: 1 | 2 | 3;
  status: QuestionStatus;
  expectedSec: number;
  /** Stem plus options. */
  wordCount: number;
  text: string;
  options: EngineOption[];
};

export type AnswerFeature = {
  answerId: string;
  ruleVersionId: string;
  studentId: string;
  sessionId: string;
  questionId: string;
  questionVersion: number;
  subtopicId: string;
  topicId: string;
  position: number;
  optionId: string;
  displayIndex: number;
  isCorrect: boolean;
  activeSec: number;
  zTime: number | null;
  ratioRaw: number;
  ratioAdj: number;
  changes: number;
  firstCorrect: boolean;
  wrongMisconceptionId: string | null;
  helpUsed: boolean;
  disrupted: boolean;
  answeredAt: string;
};

export type ScorePoint = { sessionId: string; at: string; spt: number; confidence: Confidence };

export type TopicScore = {
  studentId: string;
  topicId: string;
  ruleVersionId: string;
  spt: number | null;
  a: number;
  k: number;
  s: number;
  p: number;
  b: number;
  nEff: number;
  answers: number;
  sessions: number;
  timeRatio: number | null;
  confidence: Confidence;
  segment: Segment;
  history: ScorePoint[];
  computedAt: string;
};

export type Check = { label: string; value: string; threshold: string; met: boolean };

export type FlagEvidence = {
  answerIds: string[];
  checks: Check[];
  /** D4 only. */
  code?: string;
  label?: string;
};

export type Flag = {
  id: string;
  matchKey: string;
  studentId: string;
  topicId: string;
  subtopicId: string;
  kind: FlagKind;
  evidence: FlagEvidence;
  ruleVersionId: string;
};

export type Explain = {
  checks: Check[];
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

export type Signal = {
  id: string;
  matchKey: string;
  studentId: string;
  topicId: string;
  subtopicId: string;
  kind: SignalKind;
  finding: string;
  evidence: string;
  action: string;
  howToCheck: string;
  confidence: Confidence;
  priority: number;
  spt: number | null;
  evidenceAnswerIds: string[];
  explain: Explain;
  live: boolean;
  newestEvidenceAt: string;
  status: "open" | "decided";
  ruleVersionId: string;
  createdAt: string;
  updatedAt: string;
};

/** One D5 check; `met` = the finding applies. */
export type D5Check = { code: D5Code; met: boolean; value: string; message: string };

export type ItemStat = {
  questionId: string;
  questionVersion: number;
  ruleVersionId: string;
  n: number;
  pCorrect: number;
  discrimination: number | null;
  distractorShare: Record<string, number>;
  medianSec: number;
  sLog: number;
  changeShare: number;
  /** All five checks once n >= d5.minAnswers, else empty. */
  d5Findings: D5Check[];
};
