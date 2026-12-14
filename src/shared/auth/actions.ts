"use server";

import type { Role } from "@/shared/domain";

export async function pickRole(role: Role, redirectTo?: string): Promise<never> {
  throw new Error("not implemented");
}

export async function signOut(): Promise<never> {
  throw new Error("not implemented");
}
