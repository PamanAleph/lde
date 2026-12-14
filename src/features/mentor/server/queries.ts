import "server-only";
import type { SignalKind } from "@/shared/domain";
import type {
  ClassMap,
  FamilyDraft,
  FamilyIndexRow,
  Group,
  MentorQueue,
  SignalDetail,
  StudentDetail,
} from "../types";

export async function getMentorQueue(f?: { kind?: SignalKind; topicId?: string }): Promise<MentorQueue> {
  throw new Error("not implemented");
}

export async function getSignalDetail(signalId: string): Promise<SignalDetail | null> {
  throw new Error("not implemented");
}

export async function getStudentDetail(studentId: string): Promise<StudentDetail | null> {
  throw new Error("not implemented");
}

export async function getClassMap(): Promise<ClassMap> {
  throw new Error("not implemented");
}

export async function getGroups(): Promise<Group[]> {
  throw new Error("not implemented");
}

export async function getFamilyIndex(): Promise<FamilyIndexRow[]> {
  throw new Error("not implemented");
}

export async function getFamilyDraft(studentId: string): Promise<FamilyDraft | null> {
  throw new Error("not implemented");
}
