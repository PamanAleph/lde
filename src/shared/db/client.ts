import path from "node:path";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import ws from "ws";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const cache = globalThis as unknown as { __ldeDb?: Promise<Db> };

/**
 * Connects on first call. `LDE_DB=pglite` (file in .pglite/) or `pglite-memory` (tests) win over
 * DATABASE_URL and migrate themselves. PGlite is single-process: stop `pnpm dev` before seeding.
 */
export function getDb(): Promise<Db> {
  cache.__ldeDb ??= connect().catch((error) => {
    cache.__ldeDb = undefined;
    throw error;
  });
  return cache.__ldeDb;
}

async function connect(): Promise<Db> {
  const mode = process.env.LDE_DB;
  if (mode === "pglite" || mode === "pglite-memory") {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite(mode === "pglite" ? path.join(process.cwd(), ".pglite") : undefined);
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    return db as unknown as Db;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Put it in .env.local, or set LDE_DB=pglite for a local database.");
  }
  neonConfig.webSocketConstructor = ws;
  return drizzleNeon(new Pool({ connectionString: url }), { schema }) as unknown as Db;
}
