import "server-only";
import type { Role } from "@/shared/domain";

export function getSession(): Promise<{
  userId: string;
  role: Role;
  displayName: string;
  isGuest: boolean;
} | null> {
  throw new Error("not implemented");
}

export function requireRole(role: Role): Promise<{ userId: string; role: Role }> {
  throw new Error("not implemented");
}
