/** Real queries, actions and routes on an in-memory PGlite; only the Next request APIs are stubbed. */
import { NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as cronRecompute } from "@/app/api/cron/recompute/route";
import { POST as demoReset } from "@/app/api/demo/reset/route";
import { POST as postEvents } from "@/app/api/events/route";
import { GET as feed } from "@/app/api/mentor/feed/route";
import { createRuleVersion, previewRuleVersion, recomputeNow } from "@/features/admin/actions";
import { getAdminOverview, getRuleVersions } from "@/features/admin/server/queries";
import { saveExam, saveQuestion, setQuestionStatus } from "@/features/author/actions";
import { getExamBuilder, getQuestion, getQuestionBank, getQuestionFormOptions } from "@/features/author/server/queries";
import { startGuest } from "@/features/demo/actions";
import { getDemoState, getTryInfo } from "@/features/demo/server/queries";
import { markRead } from "@/features/family/actions";
import { getFamilySummary } from "@/features/family/server/queries";
import { approveFamilySummary, markGroupDone, reviewSignal, undoReview } from "@/features/mentor/actions";
import {
  getClassMap,
  getFamilyDraft,
  getFamilyIndex,
  getGroups,
  getMentorQueue,
  getSignalDetail,
  getStudentDetail,
} from "@/features/mentor/server/queries";
import { getSessionResume, respondToFlag, startSession } from "@/features/student/actions";
import { getMyData, getSessionResult, getSessionView, getStudentHome } from "@/features/student/server/queries";
import type { SessionView } from "@/features/student/types";
import { proxy } from "@/proxy";
import { getSession } from "@/shared/auth";
import { pickRole } from "@/shared/auth/actions";
import { DEFAULT_RULES } from "@/shared/config";
import { getDb } from "@/shared/db/client";
import * as t from "@/shared/db/schema";
import { bannedTerms, FAMILY_MAX_CHARS, type Role } from "@/shared/domain";
import type { ClientEvent } from "@/shared/events";
import { closeStaleSessions, deleteExpiredGuests, recompute, resetToSeed } from "@/shared/pipeline";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const as = async (role: Role) => {
  await expect(pickRole(role)).rejects.toThrow(`REDIRECT /${role}`);
};
const unwrap = <T>(r: { ok: true; data: T } | { ok: false; error: unknown }): T => {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.data;
};
const post = (events: ClientEvent[]) =>
  postEvents(new Request("http://t/api/events", { method: "POST", body: JSON.stringify({ events }) }));

/** Answers every question of a session; `wrongTag` picks that distractor when the question has it. */
async function answerAll(view: SessionView, wrongTag: string | null) {
  const db = await getDb();
  const options = await db.select().from(t.options);
  let mono = 1000;
  let seq = view.nextSeq - 1;
  const events: ClientEvent[] = [];
  const push = (type: ClientEvent["type"], payload: object) => {
    events.push({
      eventId: ulid(),
      studentId: view.studentId,
      sessionId: view.sessionId,
      seq: ++seq,
      clientTs: new Date().toISOString(),
      monoMs: mono,
      appVersion: "test",
      type,
      payload,
    } as ClientEvent);
  };
  push("session_start", { examId: view.examId, mode: "latihan", timeLimitSec: view.timeLimitSec });
  for (const q of view.questions) {
    push("question_shown", {
      questionId: q.questionId,
      questionVersion: q.version,
      optionOrder: q.options.map((o) => o.id),
      position: q.position,
    });
    mono += 30_000;
    const own = q.options.map((o) => options.find((x) => x.id === o.id)!);
    const pick = (wrongTag && own.find((o) => o.misconceptionId === `mc_${wrongTag}`)) || own.find((o) => o.isCorrect)!;
    push("option_selected", {
      questionId: q.questionId,
      optionId: pick.id,
      displayIndex: q.options.findIndex((o) => o.id === pick.id),
      selectionIndex: 1,
    });
    push("answer_submitted", { questionId: q.questionId, optionId: pick.id });
    mono += 500;
  }
  push("session_end", { reason: "selesai" });
  return events;
}

const PERSONA_KINDS = {
  stu_raka: "D4",
  stu_dinda: "D1",
  stu_bima: "D3",
  stu_sari: "D2",
  stu_nadia: "D1_VERIFY",
};

beforeAll(async () => {
  process.env.LDE_DB = "pglite-memory";
  process.env.DEMO_MODE = "true";
  process.env.CRON_SECRET = "cron-test";
  await resetToSeed(42);
}, 60_000);

describe("seeded app", () => {
  it("shows every persona card in the mentor queue, and D5 to the author", async () => {
    await as("mentor");
    const queue = await getMentorQueue();
    for (const [studentId, kind] of Object.entries(PERSONA_KINDS)) {
      expect(queue.cards.filter((c) => c.studentId === studentId).map((c) => c.kind)).toEqual([kind]);
    }
    expect(queue.cards.length).toBeLessThanOrEqual(10);
    expect(queue.cards.filter((c) => c.studentId === "stu_tio" || c.studentId === "stu_fajar")).toEqual([]);
    expect(queue.insufficient).toContainEqual(expect.objectContaining({ studentId: "stu_fajar", answers: 3 }));
    expect(queue.noSignalNotes.map((n) => n.studentId)).toContain("stu_tio");
    expect((await getMentorQueue({ kind: "D4" })).cards.every((c) => c.kind === "D4")).toBe(true);

    await as("author");
    const bank = await getQuestionBank();
    const codes = (id: string) => bank.rows.find((r) => r.id === id)!.findings.map((f) => f.code);
    expect(codes("q_neg_1_9")).toContain("negative_discrimination");
    expect(codes("q_lin_2_5")).toContain("time_consuming");
    expect(bank.total).toBeGreaterThanOrEqual(65);
    expect(Object.values(bank.statusCounts).reduce((a, b) => a + b)).toBe(bank.total);
  });

  it("explains a signal with stored numbers and replays the article pair", async () => {
    await as("mentor");
    const card = (await getMentorQueue()).cards.find((c) => c.studentId === "stu_raka")!;
    const detail = (await getSignalDetail(card.id))!;
    expect(detail.evidence).toHaveLength(7);
    expect(detail.explain.priority.value).toBeCloseTo(card.priority, 3);
    expect(detail.explain.spt.value).toBeCloseTo(detail.spt!, 3);
    const raka = (await getStudentDetail("stu_raka"))!;
    expect(raka.sessionCount).toBe(7);
    expect(raka.trend).toHaveLength(3);
    const quick = (await getStudentDetail("fix_a"))!.sessions[0].answers[0];
    const slow = (await getStudentDetail("fix_b"))!.sessions[0].answers[0];
    expect([quick.isCorrect, slow.isCorrect]).toEqual([true, true]);
    expect(quick.activeSec).toBeCloseTo(0.8, 1);
    expect(slow.activeSec).toBeCloseTo(40, 1);
    expect(slow.selections).toHaveLength(3);
    expect(await getStudentDetail("stu_nobody")).toBeNull();
    const map = await getClassMap();
    expect([map.rows.length, map.columns.length]).toEqual([24, 9]);
  });

  it("groups shared errors and records them as done", async () => {
    await as("mentor");
    const group = (await getGroups()).find((g) => g.code === "frac_add_across")!;
    expect(group.members.map((m) => m.studentId)).toContain("stu_raka");
    expect(group.done).toBe(false);
    expect(unwrap(await markGroupDone(group.topicId, group.code)).count).toBe(group.members.length);
    expect((await getGroups()).find((g) => g.code === group.code)!.done).toBe(true);
    const queue = await getMentorQueue();
    const raka = queue.decidedToday.find((c) => c.studentId === "stu_raka")!;
    expect(raka.decision?.verdict).toBe("done");
    for (const member of group.members) {
      const card = queue.decidedToday.find((c) => c.studentId === member.studentId)!;
      unwrap(await undoReview(card.id));
    }
    expect((await getMentorQueue()).decidedToday).toEqual([]);
  });

  it("drafts, approves and shows a family summary", async () => {
    await as("mentor");
    const card = (await getMentorQueue()).cards.find((c) => c.studentId === "stu_raka")!;
    unwrap(await reviewSignal(card.id, "agree"));
    const draft = (await getFamilyDraft("stu_raka"))!;
    expect(bannedTerms(draft.draft)).toEqual([]);
    expect(draft.draft.length).toBeLessThanOrEqual(FAMILY_MAX_CHARS);
    expect(draft.sources.length).toBeGreaterThan(0);
    const banned = await approveFamilySummary("stu_raka", "Peringkat 1 di kelas");
    expect(banned.ok).toBe(false);
    const link = unwrap(await approveFamilySummary("stu_raka", draft.draft));

    jar.clear();
    expect((await getFamilySummary(link.token))!.childName).toBe("Raka");
    expect(await getFamilySummary("unknown")).toBeNull();
    unwrap(await markRead(link.token));
    expect((await getFamilySummary(link.token))!.readAt).not.toBeNull();
    await as("mentor");
    expect((await getFamilyIndex()).find((r) => r.studentId === "stu_raka")!.status).toBe("read");
    const db = await getDb();
    await db.update(t.familySummaries).set({ expiresAt: "2020-01-01T00:00:00.000Z" });
    expect(await getFamilySummary(link.token)).toBeNull();
    unwrap(await undoReview(card.id));
  });
});

describe("mentor follow-up", () => {
  it("drafts from the newest verdict only, once per suggestion, on three lines", async () => {
    await as("mentor");
    const card = (await getMentorQueue()).cards.find((c) => c.studentId === "stu_raka")!;
    unwrap(await reviewSignal(card.id, "agree"));
    unwrap(await reviewSignal(card.id, "done"));
    let draft = (await getFamilyDraft("stu_raka"))!;
    expect(draft.sources).toHaveLength(1);
    expect(draft.draft.split("\n")).toHaveLength(3);
    unwrap(await reviewSignal(card.id, "disagree"));
    draft = (await getFamilyDraft("stu_raka"))!;
    expect(draft.sources).toEqual([]);
    for (let i = 0; i < 3; i++) unwrap(await undoReview(card.id));
    for (const { studentId } of await getFamilyIndex()) {
      const text = (await getFamilyDraft(studentId))!.draft;
      expect(text.length).toBeLessThanOrEqual(FAMILY_MAX_CHARS);
      expect(bannedTerms(text)).toEqual([]);
    }
  });

  it("keeps an open perlu dicek card when later answers stop triggering it", async () => {
    const db = await getDb();
    const nadia = eq(t.signals.studentId, "stu_nadia");
    const [version] = await db.select().from(t.ruleVersions);
    const set = (farAboveChanceMargin: number) =>
      db
        .update(t.ruleVersions)
        .set({ config: { ...version.config, d1: { ...version.config.d1, farAboveChanceMargin } } });
    // Same rule version, but the detection can no longer fire.
    await set(1);
    await recompute(version.id);
    expect((await db.select().from(t.signals).where(nadia)).map((s) => s.kind)).toContain("D1_VERIFY");
    const flags = await db.select().from(t.flags).where(eq(t.flags.studentId, "stu_nadia"));
    expect(flags.map((f) => f.kind)).toContain("D1_VERIFY");

    await as("mentor");
    const card = (await getMentorQueue()).cards.find((c) => c.kind === "D1_VERIFY")!;
    unwrap(await reviewSignal(card.id, "agree"));
    await recompute(version.id);
    expect((await db.select().from(t.signals).where(nadia)).map((s) => s.kind)).not.toContain("D1_VERIFY");

    await set(version.config.d1.farAboveChanceMargin);
    await db.delete(t.signalFeedback).where(eq(t.signalFeedback.matchKey, "stu_nadia:t_neg:D1_VERIFY"));
    await recompute(version.id);
  });
});

describe("live session", () => {
  let guestId = "";
  let view: SessionView;

  it("runs a guest session into the mentor queue", async () => {
    jar.clear();
    const { examId } = unwrap(await startGuest());
    expect((await getTryInfo()).examId).toBe(examId);
    view = unwrap(await startSession(examId));
    guestId = view.studentId;
    expect(JSON.stringify(view)).not.toMatch(/isCorrect|misconception/);
    expect(await getSessionResult(view.sessionId)).toBe("not_ended");

    const since = new Date().toISOString();
    const events = await answerAll(view, "frac_add_across");
    const started = performance.now();
    const res = await post(events);
    expect(await res.json()).toEqual({ accepted: events.length, duplicates: 0 });
    expect(performance.now() - started).toBeLessThan(5000);

    const result = await getSessionResult(view.sessionId);
    if (!result || result === "not_ended") throw new Error("not ended");
    expect(result.total).toBe(10);
    expect(result.correct).toBeLessThan(10);
    expect(result.topError?.code).toBe("frac_add_across");
    expect(result.feedback.join(" ")).not.toMatch(/D[1-5]\b|SPT|miskonsepsi/i);
    expect((await getSessionView(view.sessionId))!.answeredIds).toHaveLength(10);
    expect((await getStudentHome()).isGuest).toBe(true);
    const data = await getMyData();
    expect(data.eventCounts.find((c) => c.type === "answer_submitted")!.count).toBe(10);
    expect(data.labels[0].flagId).toMatch(/^[\w-]{22}$/); // no readable student, topic or code
    expect((await respondToFlag(`flg_rv_1_${guestId}:t_frac:D4`, "x")).ok).toBe(false);
    unwrap(await respondToFlag(data.labels[0].flagId, "saya tidak menebak", "tidak_menebak"));

    await as("mentor");
    const response = await feed(new Request(`http://t/api/mentor/feed?since=${since}`));
    const body = await response.json();
    expect(body.changed).toBe(true);
    const card = body.queue.cards[0];
    expect(card).toMatchObject({ studentId: guestId, kind: "D4", isGuest: true, live: true });
    expect(card.response.text).toBe("saya tidak menebak");
    expect(body.newIds).toContain(card.id);
    // New evidence on an existing card makes it new again.
    const db = await getDb();
    await db.update(t.signals).set({ createdAt: "2020-01-01T00:00:00.000Z" }).where(eq(t.signals.id, card.id));
    const again = await (await feed(new Request(`http://t/api/mentor/feed?since=${since}`))).json();
    expect(again.newIds).toContain(card.id);
    // The guest is pinned on top and every persona still fits under the daily cap.
    const queue = await getMentorQueue();
    for (const studentId of Object.keys(PERSONA_KINDS)) {
      expect(queue.cards.map((c) => c.studentId)).toContain(studentId);
    }
  });

  it("ignores repeats and reprocesses nothing", async () => {
    const db = await getDb();
    const before = await db.select().from(t.signals).where(eq(t.signals.studentId, guestId));
    const events = await db.select().from(t.events).where(eq(t.events.sessionId, view.sessionId));
    jar.clear();
    unwrap(await startGuest());
    expect((await post(events.map(({ serverTs: _, ...e }) => e as unknown as ClientEvent))).status).toBe(400);
    const mine = unwrap(await startSession("ex_frac_1"));
    const batch = (await answerAll(mine, null)).slice(0, 5);
    expect(await (await post(batch)).json()).toEqual({ accepted: 5, duplicates: 0 });
    expect(await (await post(batch)).json()).toEqual({ accepted: 0, duplicates: 5 });
    expect((await post(batch.map((e) => ({ ...e, sessionId: view.sessionId })))).status).toBe(403);
    expect((await post(batch.map((e) => ({ ...e, studentId: guestId })))).status).toBe(403);
    expect(await getSessionView(view.sessionId)).toBeNull();
    expect(await db.select().from(t.signals).where(eq(t.signals.studentId, guestId))).toEqual(before);
    jar.clear();
    expect((await post(batch)).status).toBe(401);
  });

  it("accepts nothing after the end, but still takes missing earlier events", async () => {
    jar.clear();
    unwrap(await startGuest());
    const session = unwrap(await startSession("ex_frac_1"));
    const all = await answerAll(session, "frac_add_across");
    const end = all.at(-1)!;
    const missing = all.slice(-4, -1); // the last question
    const trailing = { ...missing[2], eventId: ulid(), seq: end.seq + 1 };
    const first = [...all.filter((e) => !missing.includes(e)), trailing];
    expect(await (await post(first)).json()).toEqual({ accepted: first.length - 1, duplicates: 1 });
    expect(await (await post(missing)).json()).toEqual({ accepted: 3, duplicates: 0 });
    const before = await getSessionResult(session.sessionId);
    if (!before || before === "not_ended") throw new Error("not ended");
    expect(before.answers.filter((a) => a.isCorrect !== null)).toHaveLength(10);

    // Having seen the result, try to overwrite a wrong answer with a right one.
    const db = await getDb();
    const options = await db.select().from(t.options);
    const wrong = before.answers.find((a) => a.isCorrect === false)!;
    const question = session.questions[wrong.position - 1];
    const right = question.options.find((o) => options.find((x) => x.id === o.id)!.isCorrect)!;
    const forged = [end.seq + 2, end.seq, 2].map((seq) => ({
      ...missing[2],
      eventId: ulid(),
      seq,
      payload: { questionId: question.questionId, optionId: right.id },
    })) as ClientEvent[];
    const bogus = { ...forged[0], eventId: ulid(), payload: { questionId: "x", optionId: "y" } } as ClientEvent;
    const res = await post([...forged, bogus]);
    expect([res.status, await res.json()]).toEqual([200, { accepted: 0, duplicates: 4 }]);
    expect(await getSessionResult(session.sessionId)).toEqual(before);
  });

  it("cannot rewrite an answer through seq numbers left free below the end", async () => {
    jar.clear();
    unwrap(await startGuest());
    const session = unwrap(await startSession("ex_frac_1"));
    const all = await answerAll(session, "frac_add_across");
    // The crafted client numbers from 100, leaving everything below free.
    const high = all.map((e) => ({ ...e, seq: e.seq + 99 }));
    expect((await post(high)).status).toBe(200);
    const before = await getSessionResult(session.sessionId);
    if (!before || before === "not_ended") throw new Error("not ended");
    const wrong = before.answers.find((a) => a.isCorrect === false)!;
    const question = session.questions[wrong.position - 1];
    const db = await getDb();
    const options = await db.select().from(t.options);
    const right = question.options.find((o) => options.find((x) => x.id === o.id)!.isCorrect)!;
    const mine = high.filter((e) => "questionId" in e.payload && e.payload.questionId === question.questionId);
    const forged = [
      { ...mine[1], payload: { ...mine[1].payload, optionId: right.id } },
      { ...mine[2], payload: { ...mine[2].payload, optionId: right.id } },
      { ...mine[0], type: "help_opened", payload: { questionId: question.questionId, helpType: "petunjuk" } },
    ].map((e, i) => ({ ...e, eventId: ulid(), seq: 80 + i })) as ClientEvent[];
    expect(await (await post(forged)).json()).toEqual({ accepted: 0, duplicates: 3 });
    expect(await getSessionResult(session.sessionId)).toEqual(before);
  });

  it("takes version, order and position from the snapshot", async () => {
    jar.clear();
    unwrap(await startGuest());
    const session = unwrap(await startSession("ex_frac_1"));
    const [start, shown, selected] = await answerAll(session, null);
    const lie = {
      ...shown,
      payload: { ...shown.payload, questionVersion: 9, optionOrder: ["a", "b"], position: 7 },
    } as ClientEvent;
    const index = (selected.payload as { displayIndex: number }).displayIndex;
    const moved = { ...selected, payload: { ...selected.payload, displayIndex: 4 } } as ClientEvent;
    expect((await post([start, lie, moved])).status).toBe(200);
    const db = await getDb();
    const rows = await db.select().from(t.events).where(eq(t.events.sessionId, session.sessionId));
    expect(rows.find((r) => r.type === "question_shown")!.payload).toMatchObject({
      questionVersion: 1,
      optionOrder: session.questions[0].options.map((o) => o.id),
      position: 1,
    });
    expect(rows.find((r) => r.type === "option_selected")!.payload.displayIndex).toBe(index);
    const foreign = { ...selected, eventId: ulid(), seq: 9, payload: { ...selected.payload, optionId: "nope" } };
    expect((await post([foreign as ClientEvent])).status).toBe(400);
  });

  it("removes guests with everything about them", async () => {
    const db = await getDb();
    const answered = async () =>
      (await db.select().from(t.itemStats).where(eq(t.itemStats.questionId, "q_frac_1_1")))[0].n;
    expect(await answered()).toBeGreaterThan(50);
    const stale = jar.get("lde_session")!;
    await deleteExpiredGuests(0);
    expect(await answered()).toBe(50);
    // A removed guest who switches role gets the demo student, not a dead id.
    jar.set("lde_session", stale);
    await as("student");
    expect((await getSession())!.userId).toBe("stu_raka");
    expect((await db.select().from(t.users).where(eq(t.users.kind, "guest"))).length).toBe(0);
    for (const table of [t.sessions, t.events, t.signals, t.answerFeatures, t.studentResponses]) {
      expect(await db.select().from(table).where(eq(table.studentId, guestId))).toEqual([]);
    }
  });
});

describe("resume and lazy close", () => {
  const db = () => getDb();
  afterAll(() => deleteExpiredGuests(0));
  const past = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

  async function guestSession() {
    jar.clear();
    unwrap(await startGuest());
    return unwrap(await startSession("ex_frac_1"));
  }
  const endsOf = async (sessionId: string) =>
    (await (await db()).select().from(t.events).where(eq(t.events.sessionId, sessionId))).filter(
      (e) => e.type === "session_end",
    );

  it("resumes mid-session with the server clock and no keys", async () => {
    const view = await guestSession();
    const events = (await answerAll(view, null)).slice(0, 5); // start, q1 shown/selected/answered, q2 shown
    await post(events);
    const resume = unwrap(await getSessionResume(view.sessionId));
    if (resume.ended) throw new Error("ended");
    expect(resume).toMatchObject({ answeredIds: [view.questions[0].questionId], currentIndex: 1, lastSeq: 5 });
    expect(resume.lastMonoMs).toBe(events.at(-1)!.monoMs);
    expect(resume.secondsLeft).toBeGreaterThan(view.timeLimitSec - 30);
    expect(Date.parse(resume.serverNow)).toBeGreaterThan(Date.now() - 5000);
    expect(resume.questions).toEqual(view.questions);
    expect(JSON.stringify(resume)).not.toMatch(/isCorrect|misconception/);
    // Time keeps running while the page is gone.
    await (await db()).update(t.sessions).set({ startedAt: past(10) }).where(eq(t.sessions.id, view.sessionId));
    const later = unwrap(await getSessionResume(view.sessionId));
    if (later.ended) throw new Error("ended");
    expect(later.secondsLeft).toBeLessThanOrEqual(view.timeLimitSec - 600);
  });

  it("closes an expired session once as waktu_habis and processes it once", async () => {
    const view = await guestSession();
    await post((await answerAll(view, "frac_add_across")).slice(0, -1)); // all answers, no end
    expect(await getSessionResult(view.sessionId)).toBe("not_ended");
    await (await db())
      .update(t.sessions)
      .set({ startedAt: past(view.timeLimitSec / 60 + 5) })
      .where(eq(t.sessions.id, view.sessionId));

    expect(unwrap(await getSessionResume(view.sessionId))).toEqual({ ended: true, reason: "waktu_habis" });
    const ends = await endsOf(view.sessionId);
    expect(ends).toHaveLength(1);
    expect(ends[0]).toMatchObject({ appVersion: "server", seq: 2_000_000_000 });
    const features = async () =>
      (await (await db()).select().from(t.answerFeatures).where(eq(t.answerFeatures.sessionId, view.sessionId))).length;
    expect(await features()).toBe(10);
    expect(await closeStaleSessions()).toBe(0);
    expect(unwrap(await getSessionResume(view.sessionId))).toEqual({ ended: true, reason: "waktu_habis" });
    expect(await endsOf(view.sessionId)).toHaveLength(1);
    expect(await features()).toBe(10);
    expect(typeof (await getSessionResult(view.sessionId))).toBe("object");
    // A late client end does not add a second one.
    await post([{ ...(await answerAll(view, null)).at(-1)!, eventId: ulid(), seq: 99 }]);
    expect(await endsOf(view.sessionId)).toHaveLength(1);
  });

  /** Answers every question; the last question's three events are returned apart, as if still unsent. */
  async function unsentTail(shift: number) {
    const view = await guestSession();
    const all = await answerAll(view, "frac_add_across");
    const tail = all.slice(-4, -1);
    await post(all.filter((e) => !tail.includes(e) && e.type !== "session_end"));
    const database = await db();
    // The deadline passed `shift` seconds ago.
    await database
      .update(t.sessions)
      .set({ startedAt: new Date(Date.now() - (view.timeLimitSec + shift) * 1000).toISOString() })
      .where(eq(t.sessions.id, view.sessionId));
    expect(await closeStaleSessions()).toBe(1);
    return { view, tail };
  }
  const answersIn = async (sessionId: string) =>
    (await (await db()).select().from(t.answerFeatures).where(eq(t.answerFeatures.sessionId, sessionId))).length;

  it("counts answers flushed after a server close, within the grace window", async () => {
    const { view, tail } = await unsentTail(10);
    expect(await answersIn(view.sessionId)).toBe(9);
    expect(await (await post(tail)).json()).toEqual({ accepted: 3, duplicates: 0 });
    expect(await answersIn(view.sessionId)).toBe(10);
    const result = await getSessionResult(view.sessionId);
    if (!result || result === "not_ended") throw new Error("not ended");
    expect(result.answers.every((a) => a.isCorrect !== null)).toBe(true);
    expect(result.endReason).toBe("waktu_habis");
    expect(await endsOf(view.sessionId)).toHaveLength(1);

    // Having seen the result, rewriting an answered question still does nothing.
    const wrong = result.answers.find((a) => a.isCorrect === false)!;
    const q = view.questions[wrong.position - 1];
    const options = await (await db()).select().from(t.options);
    const right = q.options.find((o) => options.find((x) => x.id === o.id)!.isCorrect)!;
    const forged = { ...tail[2], eventId: ulid(), seq: 5, payload: { questionId: q.questionId, optionId: right.id } };
    expect(await (await post([forged as ClientEvent])).json()).toEqual({ accepted: 0, duplicates: 1 });
    expect(await getSessionResult(view.sessionId)).toEqual(result);
  });

  it("drops events stamped after the grace window", async () => {
    const { view, tail } = await unsentTail(60);
    expect(await (await post(tail)).json()).toEqual({ accepted: 0, duplicates: 3 });
    expect(await answersIn(view.sessionId)).toBe(9);
  });

  it("closes an overdue session at ingest and keeps only on-time events", async () => {
    const view = await guestSession();
    const all = await answerAll(view, null);
    const database = await db();
    const deadline = Date.now() - 120_000;
    await database
      .update(t.sessions)
      .set({ startedAt: new Date(deadline - view.timeLimitSec * 1000).toISOString() })
      .where(eq(t.sessions.id, view.sessionId));
    const onTime = all.slice(0, 13).map((e) => ({ ...e, clientTs: new Date(deadline - 60_000).toISOString() }));
    const late = all.slice(13, -1);
    // The student kept answering after the timer: clientTs is now, long past deadline + 30 s.
    const res = await (await post([...onTime, ...late])).json();
    expect(res).toEqual({ accepted: onTime.length, duplicates: late.length });
    expect(await answersIn(view.sessionId)).toBe(4);
    const ends = await endsOf(view.sessionId);
    expect(ends).toHaveLength(1);
    expect(ends[0].payload).toEqual({ reason: "waktu_habis" });
    const [row] = await database.select().from(t.sessions).where(eq(t.sessions.id, view.sessionId));
    expect([row.endReason, Date.parse(row.endedAt!)]).toEqual(["waktu_habis", expect.closeTo(deadline, -3)]);
  });

  it("closes a session silent for 30 minutes as ditinggalkan, but not before", async () => {
    const view = await guestSession();
    await post((await answerAll(view, null)).slice(0, 4));
    const database = await db();
    await database.update(t.sessions).set({ timeLimitSec: 7200 }).where(eq(t.sessions.id, view.sessionId));
    await database.update(t.sessions).set({ startedAt: past(60) }).where(eq(t.sessions.id, view.sessionId));
    const stamp = (minutes: number) =>
      database.update(t.events).set({ serverTs: past(minutes) }).where(eq(t.events.sessionId, view.sessionId));
    await stamp(29);
    expect(unwrap(await getSessionResume(view.sessionId))).toMatchObject({ ended: false });
    await stamp(31);
    expect(unwrap(await getSessionResume(view.sessionId))).toEqual({ ended: true, reason: "ditinggalkan" });
    expect(await endsOf(view.sessionId)).toHaveLength(1);
    const [row] = await database.select().from(t.sessions).where(eq(t.sessions.id, view.sessionId));
    expect(Date.parse(row.endedAt!)).toBeLessThan(Date.now() - 30 * 60_000);
  });

  it("refuses other students and roles, and reports an ended session", async () => {
    const view = await guestSession();
    await post(await answerAll(view, null));
    expect(unwrap(await getSessionResume(view.sessionId))).toEqual({ ended: true, reason: "selesai" });
    jar.clear();
    unwrap(await startGuest());
    expect(await getSessionResume(view.sessionId)).toMatchObject({ ok: false, error: { code: "not_found" } });
    await as("mentor");
    expect(await getSessionResume(view.sessionId)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    jar.clear();
    expect(await getSessionResume(view.sessionId)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it("shows a lazily closed session in the mentor feed", async () => {
    const view = await guestSession();
    await post((await answerAll(view, "frac_add_across")).slice(0, -1));
    await (await db())
      .update(t.sessions)
      .set({ startedAt: past(view.timeLimitSec / 60 + 5) })
      .where(eq(t.sessions.id, view.sessionId));
    const since = new Date().toISOString();
    await as("mentor");
    const body = await (await feed(new Request(`http://t/api/mentor/feed?since=${since}`))).json();
    expect(body.changed).toBe(true);
    const card = body.queue.cards.find((c: { studentId: string }) => c.studentId === view.studentId);
    expect(card).toMatchObject({ kind: "D4", live: true });
    expect(body.newIds).toContain(card.id);
    expect((await endsOf(view.sessionId))[0].payload).toEqual({ reason: "waktu_habis" });
  });
});

describe("author and admin", () => {
  it("versions a question and keeps the exam rules", async () => {
    await as("author");
    const options = await getQuestionFormOptions();
    expect(options.subtopics).toHaveLength(9);
    const detail = (await getQuestion("q_neg_1_9"))!;
    expect(detail.stats!.checks).toHaveLength(5);
    expect((await getQuestion("q_frac_1_7"))!.stats).toBeNull(); // not in an exam: no answers
    const untagged = { ...detail.input, options: detail.input.options.map((o) => ({ ...o, misconceptionId: null })) };
    expect((await saveQuestion(untagged)).ok).toBe(false);
    expect(unwrap(await saveQuestion(detail.input))).toEqual({ id: "q_neg_1_9", version: 2 });
    const revised = (await getQuestion("q_neg_1_9"))!;
    expect(revised.row).toMatchObject({ version: 2, status: "kalibrasi", n: 0 });

    const exam = await getExamBuilder("ex_neg_1");
    const ids = exam.questions.map((q) => q.questionId);
    unwrap(await saveExam({ examId: "ex_neg_1", timeLimitSec: 600, questionIds: [...ids].reverse() }));
    expect((await getExamBuilder("ex_neg_1")).questions.map((q) => q.questionId)).toEqual([...ids].reverse());
    unwrap(await setQuestionStatus("q_neg_1_9", "pensiun"));
    expect((await saveExam({ examId: "ex_neg_1", timeLimitSec: 600, questionIds: ids })).ok).toBe(false);
    expect((await saveExam({ examId: "ex_frac_1", timeLimitSec: 600, questionIds: [ids[0]] })).ok).toBe(false);
  });

  it("previews a rule change that recompute then reproduces, keeping feedback", async () => {
    await as("admin");
    const rules = { ...DEFAULT_RULES, d4: { ...DEFAULT_RULES.d4, minRepeats: 2, shareOfWrong: 0.4 } };
    const preview = unwrap(await previewRuleVersion(rules));
    const d4 = preview.rows.find((r) => r.kind === "D4")!;
    expect(d4.delta).toBeGreaterThan(0);
    const db = await getDb();
    const feedback = (await db.select().from(t.signalFeedback)).length;
    const version = unwrap(await createRuleVersion(rules, "uji D4"));
    const done = unwrap(await recomputeNow(version.id));
    expect(done.signals).toBe(preview.rows.reduce((n, r) => n + r.draft, 0));
    const versions = await getRuleVersions();
    expect(versions[0]).toMatchObject({ id: version.id, active: true, label: "v2" });
    for (const row of preview.rows) expect(versions[0].signalCounts![row.kind]).toBe(row.draft);
    expect(versions[1].signalCounts!.D4).toBeGreaterThan(0);
    expect((await db.select().from(t.signalFeedback)).length).toBe(feedback);

    const overview = await getAdminOverview();
    expect(overview.students).toBe(24);
    expect(overview.agreement.overall.total).toBeGreaterThan(0);
    expect(JSON.stringify(overview)).not.toMatch(/stu_|Raka|Rina/);
  });

  it("guards the cron and reset routes and roles", async () => {
    const cron = (secret: string) =>
      cronRecompute(new Request("http://t", { method: "POST", headers: { "x-cron-secret": secret } }));
    expect((await cron("nope")).status).toBe(401);
    expect((await cron("cron-test")).status).toBe(200);
    process.env.DEMO_MODE = "false";
    expect((await demoReset(new Request("http://t", { method: "POST" }))).status).toBe(403);
    process.env.DEMO_MODE = "true";

    await as("student");
    expect((await reviewSignal("x", "agree")).ok).toBe(false);
    await expect(getMentorQueue()).rejects.toThrow("REDIRECT /demo?denied=1");
    const request = (path: string, cookie: string) =>
      new NextRequest(`http://t${path}`, { headers: { cookie: `lde_session=${cookie}` } });
    const cookie = jar.get("lde_session")!;
    expect((await proxy(request("/student", cookie))).headers.get("location")).toBeNull();
    expect((await proxy(request("/mentor", cookie))).headers.get("location")).toContain("/demo?denied=1");
    const [body, signature] = cookie.split(".");
    const forged = Buffer.from(Buffer.from(body, "base64url").toString().replace("student", "mentor"));
    jar.set("lde_session", `${forged.toString("base64url")}.${signature}`);
    expect(await getSession()).toBeNull();
  });

  it("resets to the seed state in under 10 seconds", async () => {
    const response = await demoReset(new Request("http://t", { method: "POST" }));
    const body = await response.json();
    expect(body.seed).toBe(42);
    expect(body.ms).toBeLessThan(10_000);
    console.log(`reset took ${body.ms} ms`);
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.sessions);
    expect(n).toBe(152);
    expect((await getDemoState()).ruleLabel).toBe("v1");
  }, 30_000);
});
