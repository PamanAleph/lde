/** Question rows for the author. Never touches student identity. */
import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { observedLevel, type ItemStat } from "@/shared/engine";
import { activeRuleVersion } from "@/shared/pipeline";
import type { QuestionRow } from "../types";

export async function loadBank(db: Db) {
  const version = await activeRuleVersion(db);
  const all = (await db.select().from(t.questions)).filter((q) => !q.isFixture);
  const latest = new Map<string, (typeof all)[number]>();
  for (const q of all) if ((latest.get(q.id)?.version ?? 0) < q.version) latest.set(q.id, q);
  const stats = await db.select().from(t.itemStats).where(eq(t.itemStats.ruleVersionId, version.id));
  const topics = (await db.select().from(t.topics)).sort((a, b) => a.position - b.position);
  return {
    version,
    topics,
    questions: [...latest.values()].sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true })),
    stats: new Map<string, ItemStat>(stats.map((s) => [`${s.questionId}@${s.questionVersion}`, s])),
  };
}

export type Bank = Awaited<ReturnType<typeof loadBank>>;

export function toRow(bank: Bank, q: Bank["questions"][number]): QuestionRow {
  const subtopic = bank.topics.find((x) => x.id === q.topicId)!;
  const stat = bank.stats.get(`${q.id}@${q.version}`);
  const enough = !!stat && stat.n >= bank.version.config.d5.minAnswers;
  return {
    id: q.id,
    version: q.version,
    text: q.text,
    topicName: bank.topics.find((x) => x.id === subtopic.parentId)!.name,
    subtopicName: subtopic.name,
    status: q.status,
    difficultyAuthor: q.difficultyAuthor,
    difficultyReal: enough ? observedLevel(stat.pCorrect) : null,
    discrimination: enough ? stat.discrimination : null,
    n: stat?.n ?? 0,
    findings: (stat?.d5Findings ?? []).filter((f) => f.met).map((f) => ({ code: f.code, message: f.message })),
  };
}
