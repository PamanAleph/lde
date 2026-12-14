import { z } from "zod";

/** Stored in `rule_versions.config`. The engine never imports DEFAULT_RULES. */
export type RuleConfig = {
  minAnswersPerTopic: number;
  readingWps: number;
  disruptedFactor: number;
  reliabilityFast: number;
  d1: {
    ratioMax: number;
    minCandidates: number;
    minEvidence: number;
    chanceMargin: number;
    positionShareMin: number;
    farAboveChanceMargin: number;
  };
  d2: { shareMin: number; minChanges: number; productive: number; harmful: number };
  d3: { accMin: number; ratioMin: number };
  d4: { minRepeats: number; shareOfWrong: number; minShareCount: number };
  d5: {
    minAnswers: number;
    trapShare: number;
    confusingChangeShare: number;
    evenSpreadMax: number;
    evenMinWrong: number;
    discriminationMin: number;
    labelGap: number;
    timeFactor: number;
  };
  spt: { wA: number; wK: number; wS: number; wP: number; wB: number };
  fluency: { fullRatio: number; zeroRatio: number };
  difficultyWeights: [number, number, number];
  recencyHalfLifeSessions: number;
  confidence: { low: number; high: number; highMinSessions: number };
  segments: { mastered: number; growing: number; slowRatio: number };
  priority: { target: number; fConfidence: [number, number, number]; fUrgency: number };
  limits: { perStudent: number; perMentorPerDay: number; repeatDays: number };
};

const count = z.int().min(1);
const share = z.number().min(0).max(1);
const signedShare = z.number().min(-1).max(1);
const positive = z.number().positive();
const weight = z.number().min(0);
const score = z.number().min(0).max(100);

export const ruleConfigSchema: z.ZodType<RuleConfig> = z.strictObject({
  minAnswersPerTopic: count,
  readingWps: positive,
  disruptedFactor: positive,
  reliabilityFast: share,
  d1: z.strictObject({
    ratioMax: positive,
    minCandidates: count,
    minEvidence: z.int().min(1).max(3),
    chanceMargin: share,
    positionShareMin: share,
    farAboveChanceMargin: share,
  }),
  d2: z.strictObject({ shareMin: share, minChanges: count, productive: signedShare, harmful: signedShare }),
  d3: z.strictObject({ accMin: share, ratioMin: positive }),
  d4: z.strictObject({ minRepeats: count, shareOfWrong: share, minShareCount: count }),
  d5: z.strictObject({
    minAnswers: count,
    trapShare: share,
    confusingChangeShare: share,
    evenSpreadMax: share,
    evenMinWrong: count,
    discriminationMin: signedShare,
    labelGap: count,
    timeFactor: positive,
  }),
  spt: z.strictObject({ wA: weight, wK: weight, wS: weight, wP: weight, wB: weight }),
  fluency: z.strictObject({ fullRatio: positive, zeroRatio: positive }),
  difficultyWeights: z.tuple([positive, positive, positive]),
  recencyHalfLifeSessions: positive,
  confidence: z.strictObject({ low: positive, high: positive, highMinSessions: count }),
  segments: z.strictObject({ mastered: score, growing: score, slowRatio: positive }),
  priority: z.strictObject({ target: score, fConfidence: z.tuple([weight, weight, weight]), fUrgency: weight }),
  limits: z.strictObject({ perStudent: count, perMentorPerDay: count, repeatDays: z.int().min(0) }),
});

export const DEFAULT_RULES: RuleConfig = {
  minAnswersPerTopic: 5,
  readingWps: 6,
  disruptedFactor: 5,
  reliabilityFast: 0.5,
  d1: {
    ratioMax: 0.3,
    minCandidates: 3,
    minEvidence: 2,
    chanceMargin: 0.15,
    positionShareMin: 0.5,
    farAboveChanceMargin: 0.15,
  },
  d2: { shareMin: 0.3, minChanges: 2, productive: 0.1, harmful: -0.1 },
  d3: { accMin: 0.8, ratioMin: 1.5 },
  d4: { minRepeats: 3, shareOfWrong: 0.5, minShareCount: 2 },
  d5: {
    minAnswers: 30,
    trapShare: 0.6,
    confusingChangeShare: 0.3,
    evenSpreadMax: 0.1,
    evenMinWrong: 10,
    discriminationMin: 0,
    labelGap: 2,
    timeFactor: 2,
  },
  spt: { wA: 0.6, wK: 0.15, wS: 0.1, wP: 0.1, wB: 0.05 },
  fluency: { fullRatio: 1, zeroRatio: 2.5 },
  difficultyWeights: [0.6, 1.0, 1.4],
  recencyHalfLifeSessions: 6,
  confidence: { low: 5, high: 12, highMinSessions: 3 },
  segments: { mastered: 80, growing: 50, slowRatio: 1.5 },
  priority: { target: 80, fConfidence: [0.3, 0.7, 1.0], fUrgency: 1.0 },
  limits: { perStudent: 3, perMentorPerDay: 10, repeatDays: 7 },
};
