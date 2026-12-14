import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { getDb } from "@/shared/db/client";
import { fail, loadEnv } from "./env";

async function main() {
  loadEnv();
  const db = await getDb(); // PGlite migrates itself here
  if (process.env.LDE_DB !== "pglite") await migrate(db as never, { migrationsFolder: "drizzle" });
  console.log("Migrations applied.");
  process.exit(0);
}

main().catch(fail);
