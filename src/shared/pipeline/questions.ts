import type * as t from "@/shared/db/schema";
import type { EngineQuestion } from "@/shared/engine";

/** Table rows (or seed rows) to engine input. */
export function toEngineQuestions(rows: {
  questions: (typeof t.questions.$inferInsert)[];
  options: (typeof t.options.$inferInsert)[];
  misconceptions: (typeof t.misconceptions.$inferInsert)[];
  topics: (typeof t.topics.$inferInsert)[];
}): EngineQuestion[] {
  const tag = new Map(rows.misconceptions.map((m) => [m.id, { id: m.id, code: m.code, label: m.label }]));
  const topic = new Map(rows.topics.map((x) => [x.id, x]));
  const byQuestion = new Map<string, EngineQuestion["options"]>();
  for (const o of [...rows.options].sort((a, b) => a.position - b.position)) {
    const key = `${o.questionId}@${o.version}`;
    const list = byQuestion.get(key) ?? [];
    list.push({
      id: o.id,
      isCorrect: o.isCorrect,
      misconception: o.misconceptionId ? tag.get(o.misconceptionId)! : null,
    });
    byQuestion.set(key, list);
  }
  return rows.questions.map((q) => {
    const parent = topic.get(topic.get(q.topicId)!.parentId!)!;
    return {
      id: q.id,
      version: q.version,
      subtopicId: q.topicId,
      topicId: parent.id,
      topicName: parent.name,
      topicWeight: parent.examWeight,
      difficulty: q.difficultyAuthor,
      status: q.status,
      expectedSec: q.expectedSec,
      wordCount: q.wordCount,
      text: q.text,
      options: byQuestion.get(`${q.id}@${q.version}`) ?? [],
    };
  });
}
