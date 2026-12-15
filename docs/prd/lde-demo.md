# PRD: Learning Diagnostics Engine (proof of concept)

Status: approved. Sources are the product spec and concept document in `docs/_ref` (local, not committed). Where they differ, the spec wins.

## Problem

A score alone hides how an answer was reached. Two students can both get a green tick: one answered in under a second, the other hesitated between options that reflect a known misconception. Mentors do not see this, and so cannot tell who needs help, on what, or how to check.

## Goal / Non-goal

**Goal.** A fullstack web demo, completable by a new person in about 10 minutes, proving one claim: from behaviour events during question practice, the system gives a mentor a signal with evidence and a way to check it, and the mentor decides.

Messages the demo must convey:
1. Scores alone are not enough.
2. Signals, not verdicts: each signal has evidence and a way to check it.
3. The mentor decides, and the decisions feed calibration.
4. Only in-session practice events are recorded. No camera, microphone or screen recording.

**Non-goal.** Proving that students learn more, that thresholds are correct, or that labels match mentor judgement. No machine learning.

## User story

| Role | Question | Sees / does | Never sees |
|---|---|---|---|
| Siswa (student) | What should I practise next, and why? | Topic map, three-sentence session feedback, most frequent thinking error; answers sessions, opens hints, responds to labels | Ranking, other students, detection thresholds |
| Mentor | Who needs help today, on what, how? | Attention queue, signal cards, class map, answer trails; agree / disagree / wrong label / done, approve family summaries | Students outside own cohort |
| Penyusun soal (author) | Does my question measure what I intend? | Question bank, item statistics, D5 findings; writes questions, builds exams, revises and retires | Student identity |
| Manajemen (admin) | Which topics and questions are a problem? | Aggregates, engine agreement with mentors, rule versions and preview | Named per-student data, per-mentor ratings |
| Keluarga (family, no login) | How is my child doing, how can I help? | Mentor-approved weekly summary; marks it read | Raw labels, events, comparison with other children |

Scope: every route below. One exam is the same questions in the same order for all students; only option order is shuffled. Questions are multiple choice. Designs in `docs/_ref/design` are the approved layouts.

Routes: `/`, `/demo`, `/try`, `/student`, `/student/session/[id]`, `/student/sessions/[id]`, `/student/me/data`, `/mentor`, `/mentor/class`, `/mentor/students/[id]`, `/mentor/signals/[id]`, `/mentor/groups`, `/mentor/family/[studentId]`, `/family/[token]`, `/author`, `/author/questions/new`, `/author/questions/[id]`, `/admin`, `/admin/rules`.

## Product rules

### Events (exactly 10 types; no `confidence_rated`)

| Event | When | Payload |
|---|---|---|
| `session_start` | Session starts | `examId`, `mode` (latihan / tryout), `timeLimitSec` |
| `session_end` | Finished or left | `reason` (selesai, waktu habis, ditinggalkan) |
| `question_shown` | Question displayed | `questionId`, `questionVersion`, `optionOrder`, `position` |
| `option_selected` | Every option click | `questionId`, `optionId`, `displayIndex`, `selectionIndex` |
| `answer_submitted` | Answer sent | `questionId`, `optionId`, `isCorrect` (set by server) |
| `focus_lost` | Tab/app inactive | `questionId` |
| `focus_regained` | Active again | `questionId`, `awayMs` |
| `help_opened` | Help opened | `questionId`, `helpType` (petunjuk, pembahasan) |
| `question_skipped` | Skipped | `questionId` |
| `question_revisited` | Reopened | `questionId` |

Envelope: `eventId` (client ULID), `type`, `studentId`, `sessionId`, `seq`, `clientTs`, `monoMs` (`performance.now()`), `appVersion`, `payload`. Server adds `serverTs`. No other data is collected. Events are ordered by `seq`. An abandoned session still counts for the questions that were answered.

### Time

- Active time per question = `monoMs` from `question_shown` to `answer_submitted`, minus total `awayMs`. Above 5 x the question median it is marked "terganggu" and cut to that limit (not deleted).
- `z = (ln t - ln m_question) / s_question`. Before a question has 30 answers, `m` comes from the author's `expectedSec` and `z` is left empty.
- Time ratio = active time / question median. Adjusted ratio = time ratio / the student's own median time ratio on medium and hard questions.
- Minimum reading time = word count of question and options / 6 words per second.

### Detections

General conditions: at least 5 answers in the topic. D1 and D3 use medium and hard questions only. The comparison group is the class. D1 to D4 run per student and topic.

| Code | Name | Rule | Output |
|---|---|---|---|
| D1 | Menebak cepat | Candidate: faster than minimum reading time, or adjusted ratio < 0.3. Flag: at least 3 candidates in one session and at least 2 of 3 evidences below | "Kemungkinan menebak" with each evidence ticked or not |
| D2 | Ragu-ragu | At least 30% of answers have 2 or more changes. Final-choice advantage (final-choice accuracy minus first-choice accuracy) > +0.10 productive, < -0.10 harmful, otherwise neutral | Only harmful becomes a signal |
| D3 | Kelancaran | Weighted accuracy >= 0.80 and adjusted time ratio > 1.5 | "Paham tapi lambat" |
| D4 | Miskonsepsi dominan | The same misconception tag chosen at least 3 times, or carried by at least half of the wrong answers in that topic with at least 2 such answers | Name of the thinking error |

D1 evidences:
1. Candidate accuracy <= chance (1 / number of options) + 0.15, and lower than the student's normal-answer accuracy.
2. Time does not follow difficulty: median time on hard questions <= median time on medium questions.
3. Position bias: one display position chosen in at least 50% of candidates.

D1 never uses speed alone. Fast and correct answers on hard questions, with fast accuracy > chance + 0.15, give "perlu dicek mentor", which stays until the mentor decides. Fast and correct answers on easy questions are ignored.

D5 (soal bermasalah) runs per question, only after 30 answers. Findings go to author and admin.

| Finding | Rule |
|---|---|
| Jebakan | One wrong option holds at least 60% of all wrong answers |
| Membingungkan | At least 30% of students changed their choice 2 or more times, or wrong answers are spread evenly over all wrong options |
| Daya pembeda negatif | Correlation between correctness on this question and the score on the rest of the test is below 0 |
| Label meleset | Real difficulty differs from the author's label by 2 levels or more |
| Memakan waktu | Median time more than 2 x the median of similar questions |

D5 findings do not change the reliability weight of answers.

A question in status `kalibrasi` (fewer than 30 answers) keeps the author's difficulty label and is not used to conclude that a student is guessing or weak.

### Score, confidence, segment

- SPT (0 to 100) is computed per topic and per subtopic.
- `b_i = w_difficulty x w_recency x w_reliability`
- Difficulty weight: mudah 0.6, sedang 1.0, sulit 1.4. Recency halves every 6 sessions. Reliability 0.5 when the answer is very fast (a D1 candidate) and the student's fast accuracy is no better than chance, otherwise 1.0.
- `SPT = 100 x (0.60 A + 0.15 K + 0.10 S + 0.10 P + 0.05 B)`

| Component | Definition |
|---|---|
| A, weighted accuracy | `sum(b_i c_i) / sum(b_i)` |
| K, fluency | 1 when the median adjusted time ratio is at most 1, falling linearly to 0 at 2.5 |
| S, stability | 1 minus the spread of accuracy between sessions |
| P, recovery | Probability of a correct answer on an equivalent question after having been wrong |
| B, independence | 1 minus the share of questions where help was used |

- `n_eff = (sum b_i)^2 / sum(b_i^2)`. Below 5: "belum cukup data", no segment. 5 to 12: "perkiraan". At least 12 and at least 3 sessions on that topic: "tinggi".
- Segments: Belum cukup data (fewer than 5 answers or `n_eff` below 5); Menguasai (SPT >= 80 and time ratio <= 1.5); Paham tapi lambat (SPT >= 80 and time ratio > 1.5); Berkembang (SPT 50 to below 80); Belum paham (SPT below 50). D1, D2 and D4 markers sit on top of the segment and do not replace it.

### Signals and priority

- Each card has a finding (one sentence), evidence (two checkable numbers), action and how-to-check, plus confidence and priority.
- Cards come from flags D1 to D4, "perlu dicek mentor", and a Belum paham segment with no flag. A Paham tapi lambat segment and D3 give one card.
- Suggested actions:

| Condition | Action |
|---|---|
| Belum paham | Re-explain the topic starting from the lowest-scoring subtopic, with graded practice |
| Paham tapi lambat | Graded timed practice; teach option elimination and estimation |
| D2 harmful | Ask for a reason before changing an answer; trust first reasoning |
| Kemungkinan menebak | Talk about readiness; check understanding; lower difficulty for a while |
| Perlu dicek mentor | Ask the student to work one hard question aloud |
| Miskonsepsi dominan | Address that thinking error with two example questions |

- `Priority = topic weight x max(0, 80 - SPT) x f_confidence x f_urgency`. f_confidence: 0.3 low, 0.7 "perkiraan", 1.0 "tinggi". f_urgency = 1.0 (no deadlines in this PoC).
- At most 3 suggestions per student and 10 per mentor per day. The same suggestion is not repeated within 7 days unless the condition gets worse.

### Default rule config

Stored in `rule_versions.config`, never hard-coded.

```json
{
  "minAnswersPerTopic": 5,
  "readingWps": 6,
  "d1": {
    "ratioMax": 0.3, "minCandidates": 3, "minEvidence": 2, "chanceMargin": 0.15,
    "positionShareMin": 0.5, "farAboveChanceMargin": 0.15
  },
  "d2": { "shareMin": 0.3, "minChanges": 2, "productive": 0.1, "harmful": -0.1 },
  "d3": { "accMin": 0.8, "ratioMin": 1.5 },
  "d4": { "minRepeats": 3, "shareOfWrong": 0.5, "minShareCount": 2 },
  "d5": {
    "minAnswers": 30, "trapShare": 0.6, "confusingChangeShare": 0.3, "evenSpreadMax": 0.1,
    "evenMinWrong": 10, "discriminationMin": 0, "labelGap": 2, "timeFactor": 2
  },
  "spt": { "wA": 0.6, "wK": 0.15, "wS": 0.1, "wP": 0.1, "wB": 0.05 },
  "fluency": { "fullRatio": 1, "zeroRatio": 2.5 },
  "difficultyWeights": [0.6, 1.0, 1.4],
  "recencyHalfLifeSessions": 6,
  "confidence": { "low": 5, "high": 12, "highMinSessions": 3 },
  "priority": { "target": 80, "fConfidence": [0.3, 0.7, 1.0], "fUrgency": 1.0 },
  "limits": { "perStudent": 3, "perMentorPerDay": 10, "repeatDays": 7 }
}
```

### Vocabulary

UI language is Indonesian. Student and family screens use friendly terms:

| Mentor term | Student / family term |
|---|---|
| Menguasai | Sudah kuat |
| Berkembang | Sedang berkembang |
| Paham tapi lambat | Paham, latih kecepatan |
| Belum paham | Perlu dipelajari ulang |
| Belum cukup data | Belum cukup latihan |
| Kemungkinan menebak | sering menjawab terlalu cepat |
| Ragu-ragu | sering mengganti jawaban |

### Seed data

- One fictional maths class: 24 students, 1 mentor. Base history is 6 sessions per student (each exam twice). Raka, Dinda, Bima, Sari, Tio and Nadia have one extra, third sitting of their topic, so 150 seed sessions and 50 sittings per exam.
- Events come from a seeded generator and pass through the same engine path as real data.
- 3 topics (pecahan, bilangan bulat negatif, persamaan linear satu variabel), 3 subtopics each, 20 to 25 questions per topic (about 70 total). Every wrong option has a misconception tag, e.g. `frac_add_across`, `neg_sign_drop`, `lin_move_no_flip`.
- 3 exams, one per topic, 10 questions each.
- Planted problem questions: one negative-numbers question with a wrong key (negative discrimination) and one linear question with overlong text (time-consuming). Both are in exams and pass the 30-answer minimum.

| Persona | Third sitting | Generated pattern | Expected |
|---|---|---|---|
| Raka | Pecahan | 7 of 12 wrong fraction answers choose `frac_add_across`, normal time | D4, confidence tinggi |
| Dinda | Negatif | Hard questions below 0.3 time ratio, fast accuracy near chance, often first option position | D1, confidence tinggi |
| Bima | Pecahan | Accuracy 0.85, time ratio 1.8 | D3, confidence tinggi |
| Sari | Linear | Changes often, first choice more often right | D2 harmful |
| Tio | Linear | Changes often, final choice more often right | No signal |
| Nadia | Negatif | Fast and correct on hard questions, fast accuracy far above chance | "Perlu dicek mentor", confidence tinggi |
| Fajar | None | Only 3 answers in linear equations | "Belum cukup data" |
| 17 others | None | Random variation around Berkembang and Menguasai | Background |

## Acceptance criteria

Each stage is committed on its own.

### Stage 1: foundation

- [ ] Next.js App Router app, TypeScript strict, Tailwind, Arc UI free items installed through the shadcn CLI, blue accent, four segment tokens; lint, typecheck and build pass.
- [ ] Code is under `src/features/<domain>` and `src/shared`; `shared` imports no feature and features import no other feature, enforced by a check.
- [ ] Drizzle schema and migrations apply to an empty Neon database from `DATABASE_URL`. Tables: `users`, `cohorts`, `cohort_members`, `guardians`, `topics`, `misconceptions`, `questions`, `options`, `exams`, `exam_questions`, `sessions`, `events`, `rule_versions`, `answer_features`, `topic_scores`, `flags`, `item_stats`, `signals`, `signal_feedback`, `student_responses`, `family_summaries`.
- [ ] Indexes: `events(sessionId, seq)`, unique `events(eventId)`, `topic_scores(studentId, ruleVersionId)`, `signals(status, priority desc)`.
- [ ] `/demo` offers the four roles with no password and sets a signed session cookie; a tampered cookie is rejected.
- [ ] Opening another role's route group is refused; queries check ownership again.
- [ ] No secrets in the repository; `.env.local` and `docs/_ref/` are gitignored.

### Stage 2: engine

- [ ] `processSession({events, questions, history, itemStats, config})` returns `{answers, topicScores, flags, signals}` and does no I/O.
- [ ] Vitest fixed-case tests cover: active time and 5x cut, time ratio and reading floor, each D1 evidence, D1 to D4 just below and at threshold, each of the five D5 findings, A, K, S, P, B and SPT, `n_eff` and confidence bands, segments, priority, per-student and per-mentor caps, 7-day repeat rule.
- [ ] One test per persona produces the expected result in the persona table.
- [ ] All thresholds and weights come from the config argument.
- [ ] D1 is not raised on speed alone; D2 productive or neutral raises no signal; `kalibrasi` questions never contribute to D1 or a weakness signal.
- [ ] Each signal carries `ruleVersionId`, `evidenceAnswerIds`, finding, evidence, action, how-to-check, confidence and priority.

### Stage 3: seed

- [ ] `pnpm seed --seed 42` produces identical data on every run.
- [ ] Seed has 24 students, 1 mentor, 150 sessions (7 for each of the six personas with a third sitting, 6 for the other 18), about 70 questions and 3 exams; no wrong option lacks a tag.
- [ ] Engine over the seed gives all persona results including the stated confidence, raises D1 to D5 at least once each, and reports both planted questions as D5 findings.
- [ ] Raka's card states 7 of 12 wrong answers chose `frac_add_across`, with confidence "tinggi" from 3 fraction sessions.
- [ ] Seed includes the article pair (both correct: one "1 + 1" in 0.8 s; one fraction question in 40 s after B, C, then A), plus sample mentor decisions so agreement figures are not empty.

### Stage 4: student session and tracker

- [ ] `/student` shows the topic map in student vocabulary, a four-week trend, available exams and the next suggested practice; no ranking.
- [ ] `startSession(examId)` creates a session, shuffles option order and returns questions without answer keys; no response before session end reveals a key.
- [ ] Session screen: one question per screen, progress, time left, hint, skip, return, finish; time-out ends with `waktu habis` (server deadline), the exit button with `ditinggalkan`, and 30 minutes without events also with `ditinggalkan`; reloading or closing the tab does not end the session.
- [ ] Each of the 10 event types is emitted by its trigger with the payload above.
- [ ] Events are buffered in memory and IndexedDB, sent every 5 s or 20 events, and the rest via `navigator.sendBeacon` on close.
- [ ] `POST /api/events` validates with the Zod schema shared with the client, accepts at most 50 per batch, returns `{accepted, duplicates}`, ignores a repeated `eventId`, and rejects events for another student's session.
- [ ] `isCorrect` is set by the server; `events` rows are never updated or deleted by normal app flows (only demo reset and guest cleanup).
- [ ] The Event log panel can be opened and closed and shows exactly what is sent, live.
- [ ] `session_end` processes the session in one transaction; reprocessing the same session changes nothing.
- [ ] `/student/sessions/[id]` shows correct count, per-question result and time, three feedback sentences (one thing done well, one to improve, one next step), most frequent thinking error with two examples (when available), updated topic map; no ranking.
- [ ] `/student/me/data` shows event counts by type, sessions, who can see what, labels about the student, and a response form (`respondToFlag`).
- [ ] Student screens show no D-codes, no thresholds and no mentor-only terms (the student's own response text "saya tidak menebak" is allowed).

### Stage 5: mentor and family

- [ ] `/mentor` lists cards ordered by priority with type filter (including Belum paham) and topic filter; each card has finding, evidence, action, how to check, confidence, priority, and any student response. Caps of 3 per student and 10 per day hold.
- [ ] A newly finished session's card appears without reload within 5 s of finishing (poll `GET /api/mentor/feed?since=` every 3 s), marked as new.
- [ ] "Belum cukup data" students are listed separately and get no card.
- [ ] `reviewSignal(signalId, verdict, note)` stores `agree`, `disagree`, `wrong_label` or `done` in `signal_feedback`; a decision can be undone from the queue.
- [ ] `/mentor/signals/[id]` and its "Kenapa?" panel show the evidence answers, the rule, SPT with its five components, confidence and priority with that student's numbers, matching stored values.
- [ ] `/mentor/students/[id]` shows SPT trend per topic, per-question answer timeline (selection order, times, hints) per session, and signal and decision history.
- [ ] The two article-pair trails can be opened side by side.
- [ ] `/mentor/class` shows 24 students x 9 subtopics coloured by segment with flag codes (and `?` for "perlu dicek"), plus not-enough-data state; cells open the student.
- [ ] `/mentor/groups` groups students by shared D4 tag with confidence perkiraan or tinggi, only groups of 2 or more; "Tandai sudah dilakukan" records `done` on the related signals.
- [ ] `/mentor/family/[studentId]` drafts a summary (progress, one focus, one home support) from approved signals only, editable with preview. Approval is blocked while the text contains miskonsepsi, menebak, belum paham, D1 to D4, ragu-ragu or peringkat; over 320 characters shows a warning.
- [ ] `approveFamilySummary` creates a link valid 7 days; unapproved, expired or unknown tokens show no content.
- [ ] `/family/[token]` works without login on a 390 px screen and has "Tandai sudah dibaca".
- [ ] A mentor cannot open a student or signal outside their cohort.

### Stage 6: author and admin

- [ ] `/author` lists questions filtered by status (draf, ditinjau, kalibrasi, aktif, ditandai, pensiun) and topic, with real difficulty (proportion correct < 0.4 sulit, 0.4 to 0.75 sedang, above mudah), discrimination, answer count and D5 findings. Statistics appear from 30 answers.
- [ ] `saveQuestion` creates a new version and rejects any wrong option without a misconception tag; old answers stay bound to the old version. `setQuestionStatus` changes status.
- [ ] Question page shows distractor shares, median time and the five D5 checks.
- [ ] Exam builder adds (only aktif or kalibrasi, same topic), removes and reorders questions and sets the time limit (`saveExam`); running sessions keep the old arrangement.
- [ ] `/admin` shows segment share per subtopic, mentor agreement overall and per detection, question bank health, open D5 findings and 4-week usage; no student or mentor names.
- [ ] `/admin/rules` lists versions, edits thresholds, and shows signal-count differences per detection before saving (`previewRuleVersion`, in memory).
- [ ] `createRuleVersion(config, note)` then "Hitung ulang" rebuilds all derived tables from events; the resulting counts equal the preview; old results remain comparable; `signal_feedback` survives and stays attached to matching signals.
- [ ] `POST /api/cron/recompute` rejects requests without the secret header.
- [ ] Author sees no student identity; admin sees aggregates only.

### Stage 7: demo ready

- [ ] `/` shows the "Same green tick, two very different stories" diagram, the four messages, the event list, the demo flow, "Mulai demo" and a QR code to `/try` built from a configurable base URL.
- [ ] `/try` creates a nameless guest in the demo class and starts the demo exam on a 390 px screen; the guest's signal (when the answers trigger one) appears in the mentor queue within 5 s.
- [ ] Guest data is removed on reset or after 24 hours.
- [ ] "Reset demo" (with confirmation) restores seed state in under 10 s, only when demo mode is enabled.
- [ ] "Lompat ke langkah" is available on role screens and switches role without going through login again.
- [ ] Every screen shows the "data demo" label; all names and numbers are fictional.
- [ ] Every number on a signal card can be traced to events and formula through "Kenapa?".
- [ ] Every signal is marked as a suggestion for the mentor; nothing changes grades, promotion or sanctions.
- [ ] Playwright covers the demo flow: author, student session, feedback, mentor decision, family approval, admin recompute.
- [ ] Public GitHub repository `PamanAleph/lde` contains code and `docs/` (without `docs/_ref/`).

## Assumptions

Implementation choices where the sources are silent. Numeric ones live in the rule config or are fixed here.

- Arc UI replaces the spec's shadcn/ui styling; charts and components follow the design system page mapping. Class map is a custom grid.
- No deployment this round. Cron is an endpoint only; phone access via QR works against any base URL reachable by the phone.
- Card SPT, confidence and priority are topic-level; subtopic values drive the class map and admin view. Class-map flags sit on the subtopic holding most of the evidence.
- S: spread = standard deviation of per-session accuracy (one session gives S = 1).
- P: equivalent question = the same question in a later session (no question families in this PoC). With no such attempt, P = A.
- D5 "spread evenly": highest and lowest wrong-option shares differ by at most 0.10, checked from 10 wrong answers. "Similar questions" = same subtopic.
- "Very fast" for reliability = D1 candidate definition.
- Personal median ratio uses all the student's medium and hard answers; Bima's slowness is therefore generated in one topic only.
- Topic weight = `topics.examWeight`. A "perlu dicek" card is shown even if its priority is 0.
- Cards from live or guest sessions are pinned above older cards until decided, and count within the daily cap.
- Guests belong to the demo class so the mentor can see them.
- Agreement rate = agree / (agree + disagree + wrong_label); `done` is excluded.
- Rule editor has the four designed sliders (D1 ratio, D1 candidates, D3 ratio, D4 repeats); other config values are editable as validated JSON.
- Session mode `tryout` is accepted by the schema; only `latihan` is offered in the UI.
- Questions carry a hint text. `pembahasan` is accepted in the schema but not offered during a session.
- Feedback sentences and family drafts are template-based (no language model).
- The article pair is illustrative fixture data, excluded from class statistics ("1 + 1" is not part of the three-topic bank).
- Fajar's low-data case comes from partial sessions.
- Numbers and explanatory text in the designs are mock. Engine output and the rules above win: for example session and answer counts, and the admin note about lower reliability for D5-flagged questions (not shown).
- "Every number is explainable" applies to signal cards and signal detail.

## Out of scope

- Different questions per student, short-answer questions, question families, automatic verification questions, personal focus practice.
- Weekly goals, habit messages, pre-meeting summaries, class-wide reteach suggestions, lowering priority of repeatedly ignored suggestions.
- Intervention effectiveness, early warning, prediction accuracy and other calibration studies.
- Passwords or external auth; machine learning; per-click real-time processing; deployment.
- Before any real pilot, not in this PoC: guardian consent, personal-data-law review, retention policy (12 months for raw events is only a proposal), encryption of sensitive data, access audit log, fairness testing across devices and connections.

## Open questions
