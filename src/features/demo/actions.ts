"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { setSessionCookie } from "@/shared/auth/set-cookie";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { ActionResult } from "@/shared/domain";
import { fail, ok } from "@/shared/domain/result";
import { deleteExpiredGuests, newId } from "@/shared/pipeline";
import { DEMO_COHORT_ID } from "@/shared/seed";

/** Purges guests older than 24 h, creates a guest in the demo cohort, sets the student cookie. */
export async function startGuest(): Promise<ActionResult<{ examId: string }>> {
  await deleteExpiredGuests(24);
  const db = await getDb();
  const [exam] = await db.select().from(t.exams).where(eq(t.exams.isDemo, true));
  if (!exam) return fail("conflict", "Data demo belum dimuat");
  const id = newId("stu_guest");
  const code = randomBytes(3).toString("hex").toUpperCase();
  await db.insert(t.users).values({
    id,
    role: "student",
    displayName: `Tamu ${code}`,
    pseudonym: `G-${id.slice(-10)}`,
    kind: "guest",
    createdAt: new Date().toISOString(),
  });
  await db.insert(t.cohortMembers).values({ cohortId: DEMO_COHORT_ID, studentId: id });
  await setSessionCookie(id, "student");
  return ok({ examId: exam.id });
}
