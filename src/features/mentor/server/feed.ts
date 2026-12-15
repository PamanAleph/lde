import "server-only";
import { requireRole } from "@/shared/auth";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import type { FeedResponse } from "../types";
import { closeStaleSessions } from "@/shared/pipeline";
import { cohortSignals, scopeOf } from "./data";
import { getMentorQueue } from "./queries";

/** Covers a write that was still committing when the previous poll read. */
const SLACK_MS = 2000;

export async function getMentorFeed(since: string): Promise<FeedResponse> {
  const { userId } = await requireRole("mentor");
  await closeStaleSessions();
  const now = new Date().toISOString();
  const scope = await scopeOf(await getDb(), userId);
  const from = Date.parse(since) - SLACK_MS;
  const newer = (at: string | null) => !!at && Date.parse(at) > from;

  const signals = await cohortSignals(scope);
  const feedback = (await scope.db.select().from(t.signalFeedback)).filter((f) =>
    scope.members.has(f.matchKey.split(":")[0]),
  );
  const responses = (await scope.db.select().from(t.studentResponses)).filter((r) => scope.members.has(r.studentId));
  const changed =
    signals.some((s) => newer(s.updatedAt) || newer(s.createdAt) || newer(s.newestEvidenceAt)) ||
    feedback.some((f) => newer(f.createdAt) || newer(f.revokedAt)) ||
    responses.some((r) => newer(r.createdAt));
  if (!changed) return { now, changed, queue: null, newIds: [] };

  const queue = await getMentorQueue();
  // A card that gained evidence is as new to the mentor as a first-time one.
  const fresh = new Set(signals.filter((s) => newer(s.createdAt) || newer(s.newestEvidenceAt)).map((s) => s.id));
  return { now, changed, queue, newIds: queue.cards.filter((c) => fresh.has(c.id)).map((c) => c.id) };
}
