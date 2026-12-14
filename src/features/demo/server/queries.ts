import "server-only";
import type { DemoState, TryInfo } from "../types";

export async function getDemoState(): Promise<DemoState> {
  throw new Error("not implemented");
}

export async function getTryInfo(): Promise<TryInfo> {
  throw new Error("not implemented");
}
