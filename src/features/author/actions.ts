"use server";

import type { ActionResult, QuestionStatus } from "@/shared/domain";
import type { SaveQuestionInput } from "./types";

export async function saveQuestion(input: SaveQuestionInput): Promise<ActionResult<{ id: string; version: number }>> {
  throw new Error("not implemented");
}

export async function setQuestionStatus(id: string, status: QuestionStatus): Promise<ActionResult<null>> {
  throw new Error("not implemented");
}

/** Question order = array order; only aktif or kalibrasi, same topic. */
export async function saveExam(input: {
  examId: string;
  timeLimitSec: number;
  questionIds: string[];
}): Promise<ActionResult<null>> {
  throw new Error("not implemented");
}
