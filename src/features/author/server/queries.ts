import "server-only";
import type { QuestionStatus } from "@/shared/domain";
import type { ExamBuilder, FormOptions, QuestionBank, QuestionDetail } from "../types";

export async function getQuestionBank(f?: { status?: QuestionStatus; topicId?: string }): Promise<QuestionBank> {
  throw new Error("not implemented");
}

export async function getQuestion(id: string): Promise<QuestionDetail | null> {
  throw new Error("not implemented");
}

export async function getQuestionFormOptions(): Promise<FormOptions> {
  throw new Error("not implemented");
}

export async function getExamBuilder(examId?: string): Promise<ExamBuilder> {
  throw new Error("not implemented");
}
