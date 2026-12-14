import "server-only";
import { cookies } from "next/headers";
import type { Role } from "@/shared/domain";
import { COOKIE_NAME, MAX_AGE_SEC, signSession } from "./cookie";

/** Only callable from a server action or route handler. */
export async function setSessionCookie(userId: string, role: Role) {
  (await cookies()).set(COOKIE_NAME, await signSession(userId, role), {
    httpOnly: true,
    sameSite: "lax",
    // Plain http must keep working for a phone on the local network.
    secure: process.env.APP_BASE_URL?.startsWith("https:") ?? false,
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}
