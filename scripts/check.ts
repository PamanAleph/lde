/** Read-only report of the engine results in the database: open queue and D5 findings. */
import { eq } from "drizzle-orm";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { selectQueue } from "@/shared/engine";
import { activeRuleVersion } from "@/shared/pipeline";
import { fail, loadEnv } from "./env";

async function main() {
  loadEnv();
  const db = await getDb();
  const version = await activeRuleVersion(db);
  const signals = await db.select().from(t.signals).where(eq(t.signals.ruleVersionId, version.id));
  const queue = selectQueue(
    signals.filter((s) => s.status === "open"),
    0,
    version.config,
  );
  console.log(`Rule ${version.label}: ${signals.length} signals, ${queue.length} in the queue`);
  for (const s of queue) {
    console.log(`  ${s.studentId} ${s.kind} ${s.confidence} p=${s.priority.toFixed(1)} spt=${s.spt?.toFixed(1)}`);
    console.log(`    ${s.evidence}`);
  }
  const stats = await db.select().from(t.itemStats).where(eq(t.itemStats.ruleVersionId, version.id));
  console.log("D5:");
  for (const s of stats) {
    const met = s.d5Findings.filter((f) => f.met);
    if (met.length) console.log(`  ${s.questionId} n=${s.n} ${met.map((f) => `${f.code} (${f.value})`).join(", ")}`);
  }
  process.exit(0);
}

main().catch(fail);
