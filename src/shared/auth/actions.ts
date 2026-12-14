"use server";

import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/shared/db/client";
import { users } from "@/shared/db/schema";
import type { Role } from "@/shared/domain";
import { COOKIE_NAME, verifySession } from "./cookie";
import { setSessionCookie } from "./set-cookie";

/** The demo's fixed accounts: no password by design. */
const DEMO_USER: Record<Role, string> = {
  student: "stu_raka",
  mentor: "mentor_rina",
  author: "author_demo",
  admin: "admin_demo",
};

export async function pickRole(role: Role, redirectTo?: string): Promise<never> {
  if (!Object.hasOwn(DEMO_USER, role)) redirect("/demo?denied=1");
  const current = await verifySession((await cookies()).get(COOKIE_NAME)?.value);
  // A guest who jumps back to the student screens stays the same student, unless already removed.
  let userId = DEMO_USER[role];
  if (role === "student" && current?.role === "student") {
    const [user] = await (await getDb())
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, current.userId), eq(users.role, "student")));
    if (user) userId = user.id;
  }
  await setSessionCookie(userId, role);
  // Same-origin paths only.
  redirect(redirectTo && /^\/(?![/\\])/.test(redirectTo) ? redirectTo : `/${role}`);
}

export async function signOut(): Promise<never> {
  (await cookies()).delete(COOKIE_NAME);
  redirect("/demo");
}
