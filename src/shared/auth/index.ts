import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/shared/db/client";
import { users } from "@/shared/db/schema";
import type { Role } from "@/shared/domain";
import { COOKIE_NAME, verifySession } from "./cookie";

/** null when the cookie is missing or tampered with, or the user no longer exists. */
export async function getSession(): Promise<{
  userId: string;
  role: Role;
  displayName: string;
  isGuest: boolean;
} | null> {
  const payload = await verifySession((await cookies()).get(COOKIE_NAME)?.value);
  if (!payload) return null;
  const [user] = await (await getDb()).select().from(users).where(eq(users.id, payload.userId));
  if (!user || user.role !== payload.role) return null;
  return { userId: user.id, role: user.role, displayName: user.displayName, isGuest: user.kind === "guest" };
}

export async function requireRole(role: Role): Promise<{ userId: string; role: Role }> {
  const session = await getSession();
  if (session?.role !== role) redirect("/demo?denied=1");
  return { userId: session.userId, role };
}
