import "server-only";
import type { AdminOverview, RuleVersionRow } from "../types";

export async function getAdminOverview(): Promise<AdminOverview> {
  throw new Error("not implemented");
}

export async function getRuleVersions(): Promise<RuleVersionRow[]> {
  throw new Error("not implemented");
}
