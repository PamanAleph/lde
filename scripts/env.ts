import { existsSync } from "node:fs";

/** Loads .env.local then .env; values already in the environment win. */
export function loadEnv() {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
}

export function fail(error: unknown): never {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
