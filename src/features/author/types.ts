import type { D5Code, QuestionStatus } from "@/shared/domain";

export type Level = 1 | 2 | 3;

export type SaveQuestionInput = {
  id?: string;
  text: string;
  hint: string;
  explanation: string;
  subtopicId: string;
  difficulty: Level;
  expectedSec: number;
  /** 2 to 5, exactly one correct, every wrong one tagged. */
  options: { text: string; isCorrect: boolean; misconceptionId: string | null }[];
};

export type Finding = { code: D5Code; message: string };

export type QuestionRow = {
  id: string;
  version: number;
  text: string;
  topicName: string;
  subtopicName: string;
  status: QuestionStatus;
  difficultyAuthor: Level;
  difficultyReal: Level | null;
  discrimination: number | null;
  n: number;
  findings: Finding[];
};

export type QuestionBank = {
  total: number;
  statusCounts: Record<QuestionStatus, number>;
  topics: { id: string; name: string }[];
  rows: QuestionRow[];
};

export type QuestionDetail = {
  row: QuestionRow;
  input: SaveQuestionInput;
  wordCount: number;
  readingSec: number;
  /** null below 30 answers. */
  stats: {
    pCorrect: number;
    discrimination: number | null;
    medianSec: number;
    expectedRatio: number;
    wrongCount: number;
    distractors: { text: string; code: string; share: number }[];
    trapShare: number;
    checks: { code: D5Code; pass: boolean; value: string }[];
  } | null;
};

export type FormOptions = {
  subtopics: { id: string; name: string; topicId: string; topicName: string }[];
  misconceptions: { id: string; topicId: string; code: string; label: string }[];
};

export type ExamQ = {
  questionId: string;
  text: string;
  subtopicName: string;
  difficulty: Level;
  flagged: boolean;
};

export type ExamBuilder = {
  exams: { id: string; title: string }[];
  examId: string;
  timeLimitSec: number;
  questions: ExamQ[];
  available: ExamQ[];
};
