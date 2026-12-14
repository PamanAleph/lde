CREATE TABLE "answer_features" (
	"answer_id" text NOT NULL,
	"rule_version_id" text NOT NULL,
	"student_id" text NOT NULL,
	"session_id" text NOT NULL,
	"question_id" text NOT NULL,
	"question_version" integer NOT NULL,
	"subtopic_id" text NOT NULL,
	"topic_id" text NOT NULL,
	"position" integer NOT NULL,
	"option_id" text NOT NULL,
	"display_index" integer NOT NULL,
	"is_correct" boolean NOT NULL,
	"active_sec" real NOT NULL,
	"z_time" real,
	"ratio_raw" real NOT NULL,
	"ratio_adj" real NOT NULL,
	"changes" integer NOT NULL,
	"first_correct" boolean NOT NULL,
	"wrong_misconception_id" text,
	"help_used" boolean NOT NULL,
	"disrupted" boolean NOT NULL,
	"answered_at" timestamp with time zone NOT NULL,
	CONSTRAINT "answer_features_answer_id_rule_version_id_pk" PRIMARY KEY("answer_id","rule_version_id")
);
--> statement-breakpoint
CREATE TABLE "cohort_members" (
	"cohort_id" text NOT NULL,
	"student_id" text NOT NULL,
	CONSTRAINT "cohort_members_cohort_id_student_id_pk" PRIMARY KEY("cohort_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "cohorts" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"mentor_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"student_id" text NOT NULL,
	"type" text NOT NULL,
	"seq" integer NOT NULL,
	"client_ts" timestamp with time zone NOT NULL,
	"mono_ms" double precision NOT NULL,
	"server_ts" timestamp with time zone NOT NULL,
	"app_version" text NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_questions" (
	"exam_id" text NOT NULL,
	"question_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "exam_questions_exam_id_question_id_pk" PRIMARY KEY("exam_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "exams" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"topic_id" text NOT NULL,
	"time_limit_sec" integer NOT NULL,
	"status" text NOT NULL,
	"is_demo" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "family_summaries" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"week_of" date NOT NULL,
	"draft" text NOT NULL,
	"final_text" text,
	"token" text,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	CONSTRAINT "family_summaries_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"id" text PRIMARY KEY NOT NULL,
	"match_key" text NOT NULL,
	"student_id" text NOT NULL,
	"topic_id" text NOT NULL,
	"subtopic_id" text NOT NULL,
	"kind" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"rule_version_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guardians" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"display_name" text NOT NULL,
	"contact" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_stats" (
	"question_id" text NOT NULL,
	"question_version" integer NOT NULL,
	"rule_version_id" text NOT NULL,
	"n" integer NOT NULL,
	"p_correct" real NOT NULL,
	"discrimination" real,
	"distractor_share" jsonb NOT NULL,
	"median_sec" real NOT NULL,
	"s_log" real NOT NULL,
	"change_share" real NOT NULL,
	"d5_findings" jsonb NOT NULL,
	CONSTRAINT "item_stats_question_id_question_version_rule_version_id_pk" PRIMARY KEY("question_id","question_version","rule_version_id")
);
--> statement-breakpoint
CREATE TABLE "misconceptions" (
	"id" text PRIMARY KEY NOT NULL,
	"topic_id" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"explanation" text NOT NULL,
	CONSTRAINT "misconceptions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "options" (
	"id" text PRIMARY KEY NOT NULL,
	"question_id" text NOT NULL,
	"version" integer NOT NULL,
	"text" text NOT NULL,
	"is_correct" boolean NOT NULL,
	"misconception_id" text,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" text NOT NULL,
	"version" integer NOT NULL,
	"topic_id" text NOT NULL,
	"text" text NOT NULL,
	"hint" text NOT NULL,
	"explanation" text NOT NULL,
	"difficulty_author" integer NOT NULL,
	"expected_sec" integer NOT NULL,
	"word_count" integer NOT NULL,
	"status" text NOT NULL,
	"is_fixture" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "questions_id_version_pk" PRIMARY KEY("id","version")
);
--> statement-breakpoint
CREATE TABLE "rule_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"config" jsonb NOT NULL,
	"note" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"activated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"exam_id" text NOT NULL,
	"mode" text NOT NULL,
	"source" text NOT NULL,
	"time_limit_sec" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" text
);
--> statement-breakpoint
CREATE TABLE "signal_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"signal_id" text NOT NULL,
	"match_key" text NOT NULL,
	"mentor_id" text NOT NULL,
	"verdict" text NOT NULL,
	"note" text,
	"spt_snapshot" real,
	"created_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "signals" (
	"id" text PRIMARY KEY NOT NULL,
	"match_key" text NOT NULL,
	"student_id" text NOT NULL,
	"topic_id" text NOT NULL,
	"subtopic_id" text NOT NULL,
	"kind" text NOT NULL,
	"finding" text NOT NULL,
	"evidence" text NOT NULL,
	"action" text NOT NULL,
	"how_to_check" text NOT NULL,
	"confidence" text NOT NULL,
	"priority" real NOT NULL,
	"spt" real,
	"evidence_answer_ids" jsonb NOT NULL,
	"explain" jsonb NOT NULL,
	"live" boolean NOT NULL,
	"newest_evidence_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"rule_version_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_responses" (
	"id" text PRIMARY KEY NOT NULL,
	"flag_id" text NOT NULL,
	"match_key" text NOT NULL,
	"student_id" text NOT NULL,
	"reason" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topic_scores" (
	"student_id" text NOT NULL,
	"topic_id" text NOT NULL,
	"rule_version_id" text NOT NULL,
	"spt" real,
	"a" real NOT NULL,
	"k" real NOT NULL,
	"s" real NOT NULL,
	"p" real NOT NULL,
	"b" real NOT NULL,
	"n_eff" real NOT NULL,
	"answers" integer NOT NULL,
	"sessions" integer NOT NULL,
	"time_ratio" real,
	"confidence" text NOT NULL,
	"segment" text NOT NULL,
	"history" jsonb NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "topic_scores_student_id_topic_id_rule_version_id_pk" PRIMARY KEY("student_id","topic_id","rule_version_id")
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" text PRIMARY KEY NOT NULL,
	"parent_id" text,
	"level" text NOT NULL,
	"name" text NOT NULL,
	"exam_weight" real NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"display_name" text NOT NULL,
	"pseudonym" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "users_pseudonym_unique" UNIQUE("pseudonym")
);
--> statement-breakpoint
ALTER TABLE "cohort_members" ADD CONSTRAINT "cohort_members_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_members" ADD CONSTRAINT "cohort_members_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_mentor_id_users_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_summaries" ADD CONSTRAINT "family_summaries_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "misconceptions" ADD CONSTRAINT "misconceptions_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "options" ADD CONSTRAINT "options_misconception_id_misconceptions_id_fk" FOREIGN KEY ("misconception_id") REFERENCES "public"."misconceptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "options" ADD CONSTRAINT "options_question_id_version_questions_id_version_fk" FOREIGN KEY ("question_id","version") REFERENCES "public"."questions"("id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_session_seq" ON "events" USING btree ("session_id","seq");--> statement-breakpoint
CREATE INDEX "signals_status_priority" ON "signals" USING btree ("status","priority" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "topic_scores_student_rule" ON "topic_scores" USING btree ("student_id","rule_version_id");