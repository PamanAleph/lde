import "server-only";
import type { MyData, SessionResult, SessionView, StudentHome } from "../types";

export async function getStudentHome(): Promise<StudentHome> {
  throw new Error("not implemented");
}

export async function getSessionView(sessionId: string): Promise<SessionView | null> {
  throw new Error("not implemented");
}

export async function getSessionResult(sessionId: string): Promise<SessionResult | "not_ended" | null> {
  throw new Error("not implemented");
}

export async function getMyData(): Promise<MyData> {
  throw new Error("not implemented");
}
