export type DemoState = {
  demoMode: boolean;
  seed: 42;
  students: number;
  guestSessionsToday: number;
  ruleLabel: string;
};

export type TryInfo = {
  examId: string;
  title: string;
  questionCount: number;
  timeLimitSec: number;
  subtopicCount: number;
};
