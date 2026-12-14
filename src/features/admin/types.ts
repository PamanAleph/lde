import type { RuleConfig } from "@/shared/config";
import type { D5Code, QuestionStatus, Segment, SignalKind } from "@/shared/domain";

export type AdminOverview = {
  students: number;
  sessions: number;
  guestSessions: number;
  ruleLabel: string;
  computedAt: string;
  segments: { subtopicId: string; name: string; counts: Record<Segment, number> }[];
  agreement: {
    overall: { agree: number; total: number };
    byKind: { kind: SignalKind; agree: number; disagree: number; wrongLabel: number }[];
  };
  bank: { statusCounts: Record<QuestionStatus, number>; calibrating: number };
  d5: { questionId: string; findings: { code: D5Code; message: string }[] }[];
  usage: {
    sessionsEnded: number;
    sessionsStarted: number;
    medianDurationSec: number;
    signals: number;
    familyApproved: number;
  };
};

export type RuleVersionRow = {
  id: string;
  label: string;
  note: string;
  createdAt: string;
  active: boolean;
  config: RuleConfig;
  signalCounts: Record<SignalKind, number> | null;
};

export type RulePreview = { rows: { kind: SignalKind; current: number; draft: number; delta: number }[] };
