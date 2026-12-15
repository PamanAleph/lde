import {
  boolean,
  customType,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
} from "drizzle-orm/pg-core";
import type { RuleConfig } from "@/shared/config";
import type {
  Confidence,
  EndReason,
  FlagKind,
  QuestionStatus,
  Role,
  Segment,
  SignalKind,
  Verdict,
} from "@/shared/domain";
import type { D5Check, Explain, FlagEvidence, ScorePoint } from "@/shared/engine/types";

/** timestamptz read back as ISO 8601. */
const ts = customType<{ data: string; driverData: string | Date }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
  toDriver: (value) => value,
});

const id = () => text("id").primaryKey();

export const users = pgTable("users", {
  id: id(),
  role: text("role").$type<Role>().notNull(),
  displayName: text("display_name").notNull(),
  pseudonym: text("pseudonym").notNull().unique(),
  kind: text("kind").$type<"seed" | "guest" | "fixture">().notNull(),
  createdAt: ts("created_at").notNull(),
});

export const cohorts = pgTable("cohorts", {
  id: id(),
  name: text("name").notNull(),
  mentorId: text("mentor_id")
    .notNull()
    .references(() => users.id),
});

export const cohortMembers = pgTable(
  "cohort_members",
  {
    cohortId: text("cohort_id")
      .notNull()
      .references(() => cohorts.id),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.cohortId, t.studentId] })],
);

export const guardians = pgTable("guardians", {
  id: id(),
  studentId: text("student_id")
    .notNull()
    .references(() => users.id),
  displayName: text("display_name").notNull(),
  contact: text("contact").notNull(),
});

export const topics = pgTable("topics", {
  id: id(),
  parentId: text("parent_id"),
  level: text("level").$type<"mapel" | "topik" | "subtopik">().notNull(),
  name: text("name").notNull(),
  examWeight: real("exam_weight").notNull(),
  position: integer("position").notNull(),
});

export const misconceptions = pgTable("misconceptions", {
  id: id(),
  topicId: text("topic_id")
    .notNull()
    .references(() => topics.id),
  code: text("code").notNull().unique(),
  label: text("label").notNull(),
  explanation: text("explanation").notNull(),
});

export const questions = pgTable(
  "questions",
  {
    id: text("id").notNull(),
    version: integer("version").notNull(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    text: text("text").notNull(),
    hint: text("hint").notNull(),
    explanation: text("explanation").notNull(),
    difficultyAuthor: integer("difficulty_author").$type<1 | 2 | 3>().notNull(),
    expectedSec: integer("expected_sec").notNull(),
    wordCount: integer("word_count").notNull(),
    status: text("status").$type<QuestionStatus>().notNull(),
    isFixture: boolean("is_fixture").notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.id, t.version] })],
);

export const options = pgTable(
  "options",
  {
    id: id(),
    questionId: text("question_id").notNull(),
    version: integer("version").notNull(),
    text: text("text").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    misconceptionId: text("misconception_id").references(() => misconceptions.id),
    position: integer("position").notNull(),
  },
  (t) => [foreignKey({ columns: [t.questionId, t.version], foreignColumns: [questions.id, questions.version] })],
);

export const exams = pgTable("exams", {
  id: id(),
  title: text("title").notNull(),
  topicId: text("topic_id")
    .notNull()
    .references(() => topics.id),
  timeLimitSec: integer("time_limit_sec").notNull(),
  status: text("status").$type<"draf" | "aktif">().notNull(),
  isDemo: boolean("is_demo").notNull(),
});

export const examQuestions = pgTable(
  "exam_questions",
  {
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id),
    questionId: text("question_id").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.examId, t.questionId] })],
);

export type SnapshotItem = { questionId: string; version: number; optionOrder: string[] };

export const sessions = pgTable("sessions", {
  id: id(),
  studentId: text("student_id")
    .notNull()
    .references(() => users.id),
  examId: text("exam_id")
    .notNull()
    .references(() => exams.id),
  mode: text("mode").$type<"latihan" | "tryout">().notNull(),
  source: text("source").$type<"seed" | "live">().notNull(),
  timeLimitSec: integer("time_limit_sec").notNull(),
  snapshot: jsonb("snapshot").$type<SnapshotItem[]>().notNull(),
  startedAt: ts("started_at").notNull(),
  endedAt: ts("ended_at"),
  endReason: text("end_reason").$type<EndReason>(),
},
(t) => [index("sessions_ended_at").on(t.endedAt)]);

export const events = pgTable(
  "events",
  {
    eventId: text("event_id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id),
    studentId: text("student_id").notNull(),
    type: text("type").notNull(),
    seq: integer("seq").notNull(),
    clientTs: ts("client_ts").notNull(),
    monoMs: doublePrecision("mono_ms").notNull(),
    serverTs: ts("server_ts").notNull(),
    appVersion: text("app_version").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index("events_session_seq").on(t.sessionId, t.seq)],
);

export const ruleVersions = pgTable("rule_versions", {
  id: id(),
  label: text("label").notNull(),
  config: jsonb("config").$type<RuleConfig>().notNull(),
  note: text("note").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: ts("created_at").notNull(),
  activatedAt: ts("activated_at"),
});

export const answerFeatures = pgTable(
  "answer_features",
  {
    answerId: text("answer_id").notNull(),
    ruleVersionId: text("rule_version_id").notNull(),
    studentId: text("student_id").notNull(),
    sessionId: text("session_id").notNull(),
    questionId: text("question_id").notNull(),
    questionVersion: integer("question_version").notNull(),
    subtopicId: text("subtopic_id").notNull(),
    topicId: text("topic_id").notNull(),
    position: integer("position").notNull(),
    optionId: text("option_id").notNull(),
    displayIndex: integer("display_index").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    activeSec: real("active_sec").notNull(),
    zTime: real("z_time"),
    ratioRaw: real("ratio_raw").notNull(),
    ratioAdj: real("ratio_adj").notNull(),
    changes: integer("changes").notNull(),
    firstCorrect: boolean("first_correct").notNull(),
    wrongMisconceptionId: text("wrong_misconception_id"),
    helpUsed: boolean("help_used").notNull(),
    disrupted: boolean("disrupted").notNull(),
    answeredAt: ts("answered_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.answerId, t.ruleVersionId] })],
);

export const topicScores = pgTable(
  "topic_scores",
  {
    studentId: text("student_id").notNull(),
    topicId: text("topic_id").notNull(),
    ruleVersionId: text("rule_version_id").notNull(),
    spt: real("spt"),
    a: real("a").notNull(),
    k: real("k").notNull(),
    s: real("s").notNull(),
    p: real("p").notNull(),
    b: real("b").notNull(),
    nEff: real("n_eff").notNull(),
    answers: integer("answers").notNull(),
    sessions: integer("sessions").notNull(),
    timeRatio: real("time_ratio"),
    confidence: text("confidence").$type<Confidence>().notNull(),
    segment: text("segment").$type<Segment>().notNull(),
    history: jsonb("history").$type<ScorePoint[]>().notNull(),
    computedAt: ts("computed_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.studentId, t.topicId, t.ruleVersionId] }),
    index("topic_scores_student_rule").on(t.studentId, t.ruleVersionId),
  ],
);

export const flags = pgTable("flags", {
  id: id(),
  matchKey: text("match_key").notNull(),
  studentId: text("student_id").notNull(),
  topicId: text("topic_id").notNull(),
  subtopicId: text("subtopic_id").notNull(),
  kind: text("kind").$type<FlagKind>().notNull(),
  evidence: jsonb("evidence").$type<FlagEvidence>().notNull(),
  ruleVersionId: text("rule_version_id").notNull(),
});

export const itemStats = pgTable(
  "item_stats",
  {
    questionId: text("question_id").notNull(),
    questionVersion: integer("question_version").notNull(),
    ruleVersionId: text("rule_version_id").notNull(),
    n: integer("n").notNull(),
    pCorrect: real("p_correct").notNull(),
    discrimination: real("discrimination"),
    distractorShare: jsonb("distractor_share").$type<Record<string, number>>().notNull(),
    medianSec: real("median_sec").notNull(),
    sLog: real("s_log").notNull(),
    changeShare: real("change_share").notNull(),
    d5Findings: jsonb("d5_findings").$type<D5Check[]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.questionId, t.questionVersion, t.ruleVersionId] })],
);

export const signals = pgTable(
  "signals",
  {
    id: id(),
    matchKey: text("match_key").notNull(),
    studentId: text("student_id").notNull(),
    topicId: text("topic_id").notNull(),
    subtopicId: text("subtopic_id").notNull(),
    kind: text("kind").$type<SignalKind>().notNull(),
    finding: text("finding").notNull(),
    evidence: text("evidence").notNull(),
    action: text("action").notNull(),
    howToCheck: text("how_to_check").notNull(),
    confidence: text("confidence").$type<Confidence>().notNull(),
    priority: real("priority").notNull(),
    spt: real("spt"),
    evidenceAnswerIds: jsonb("evidence_answer_ids").$type<string[]>().notNull(),
    explain: jsonb("explain").$type<Explain>().notNull(),
    live: boolean("live").notNull(),
    newestEvidenceAt: ts("newest_evidence_at").notNull(),
    status: text("status").$type<"open" | "decided">().notNull(),
    ruleVersionId: text("rule_version_id").notNull(),
    createdAt: ts("created_at").notNull(),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [index("signals_status_priority").on(t.status, t.priority.desc())],
);

export const signalFeedback = pgTable("signal_feedback", {
  id: id(),
  signalId: text("signal_id").notNull(),
  matchKey: text("match_key").notNull(),
  mentorId: text("mentor_id").notNull(),
  verdict: text("verdict").$type<Verdict>().notNull(),
  note: text("note"),
  sptSnapshot: real("spt_snapshot"),
  createdAt: ts("created_at").notNull(),
  revokedAt: ts("revoked_at"),
});

export const studentResponses = pgTable("student_responses", {
  id: id(),
  flagId: text("flag_id").notNull(),
  matchKey: text("match_key").notNull(),
  studentId: text("student_id").notNull(),
  reason: text("reason").$type<"tidak_menebak" | "salah_klik" | "label_tidak_tepat" | "lainnya">().notNull(),
  text: text("text").notNull(),
  createdAt: ts("created_at").notNull(),
});

export const familySummaries = pgTable("family_summaries", {
  id: id(),
  studentId: text("student_id")
    .notNull()
    .references(() => users.id),
  weekOf: date("week_of").notNull(),
  draft: text("draft").notNull(),
  finalText: text("final_text"),
  token: text("token").unique(),
  approvedBy: text("approved_by"),
  approvedAt: ts("approved_at"),
  expiresAt: ts("expires_at"),
  readAt: ts("read_at"),
});
