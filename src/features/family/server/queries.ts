import "server-only";
import type { FamilySummary } from "../types";

/** null if unknown, expired or unapproved. */
export async function getFamilySummary(token: string): Promise<FamilySummary | null> {
  throw new Error("not implemented");
}
