import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { familyTokenSchema } from "../schema";
import type { FamilySummary } from "../types";

/** null if unknown, expired or unapproved. No login: the token is the credential. */
export async function getFamilySummary(token: string): Promise<FamilySummary | null> {
  if (!familyTokenSchema.safeParse({ token }).success) return null;
  const db = await getDb();
  const [row] = await db.select().from(t.familySummaries).where(eq(t.familySummaries.token, token));
  if (!row?.approvedAt || !row.finalText || !row.expiresAt || Date.parse(row.expiresAt) <= Date.now()) return null;
  const [child] = await db.select().from(t.users).where(eq(t.users.id, row.studentId));
  const [mentor] = await db.select().from(t.users).where(eq(t.users.id, row.approvedBy!));
  return {
    childName: child.displayName,
    mentorName: mentor.displayName,
    weekOf: row.weekOf,
    text: row.finalText,
    expiresAt: row.expiresAt,
    readAt: row.readAt,
  };
}
