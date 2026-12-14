/**
 * Deterministic seed: a seeded PRNG and a fixed calendar, never Date.now or Math.random.
 * Persona patterns follow the PRD persona table.
 */
import { DEFAULT_RULES } from "@/shared/config";
import type * as t from "@/shared/db/schema";
import { BANK, EXAMS, EXPECTED_SEC, LONG_QUESTION, MISCONCEPTIONS, SUBTOPICS, TOPICS, WRONG_KEY_QUESTION } from "./bank";

export const MENTOR_ID = "mentor_rina";
export const AUTHOR_ID = "author_demo";
export const ADMIN_ID = "admin_demo";
export const DEMO_STUDENT_ID = "stu_raka";
export const DEMO_EXAM_ID = "ex_frac_1";
export const DEMO_COHORT_ID = "coh_demo";
export const FIXTURE_IDS = ["fix_a", "fix_b"] as const;
export const DEFAULT_SEED = 42;
export const RULE_V1 = "rv_1";

const PERSONAS = ["raka", "dinda", "bima", "sari", "tio", "nadia", "fajar"];
const BACKGROUND = [
  "Ayu",
  "Bagas",
  "Citra",
  "Danu",
  "Eka",
  "Gilang",
  "Hana",
  "Intan",
  "Joko",
  "Kirana",
  "Lukman",
  "Maya",
  "Nanda",
  "Oka",
  "Putri",
  "Rizki",
  "Wulan",
];
const THIRD_SITTING: Record<string, string> = {
  stu_raka: "ex_frac_1",
  stu_dinda: "ex_neg_1",
  stu_bima: "ex_frac_1",
  stu_sari: "ex_lin_1",
  stu_tio: "ex_lin_1",
  stu_nadia: "ex_neg_1",
};
const ROUND_DAYS = ["2026-11-09", "2026-11-13", "2026-11-17", "2026-11-23", "2026-11-27", "2026-12-01"];
const LAST_DAY = "2026-12-14";

export type Generated = {
  master: {
    users: (typeof t.users.$inferInsert)[];
    cohorts: (typeof t.cohorts.$inferInsert)[];
    cohortMembers: (typeof t.cohortMembers.$inferInsert)[];
    guardians: (typeof t.guardians.$inferInsert)[];
    topics: (typeof t.topics.$inferInsert)[];
    misconceptions: (typeof t.misconceptions.$inferInsert)[];
    questions: (typeof t.questions.$inferInsert)[];
    options: (typeof t.options.$inferInsert)[];
    exams: (typeof t.exams.$inferInsert)[];
    examQuestions: (typeof t.examQuestions.$inferInsert)[];
    sessions: (typeof t.sessions.$inferInsert)[];
  };
  events: (typeof t.events.$inferInsert)[];
  feedback: (typeof t.signalFeedback.$inferInsert)[];
  rules: (typeof t.ruleVersions.$inferInsert)[];
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const wordCount = (text: string, optionTexts: string[]) =>
  [text, ...optionTexts].join(" ").split(/\s+/).filter(Boolean).length;

/** How one answer is played out. `picks` are option indexes (0 = keyed), last one is submitted. */
type Plan = { picks: number[]; sec: number; help?: boolean; displayIndex?: number };

export function generate(seed: number): Generated {
  const rnd = mulberry32(seed);
  const chance = (p: number) => rnd() < p;
  const chars = (n: number) => Array.from({ length: n }, () => CROCKFORD[Math.floor(rnd() * 32)]).join("");
  const ulid = (ms: number) => {
    let time = "";
    for (let i = 0, rest = ms; i < 10; i++, rest = Math.floor(rest / 32)) time = CROCKFORD[rest % 32] + time;
    return time + chars(16);
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const shuffle = <T>(xs: T[]) => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const created = "2026-11-01T00:00:00.000Z";
  const students = [
    ...PERSONAS.map((p) => ({ id: `stu_${p}`, name: p[0].toUpperCase() + p.slice(1) })),
    ...BACKGROUND.map((name) => ({ id: `stu_${name.toLowerCase()}`, name })),
  ];
  const user = (id: string, role: "student" | "mentor" | "author" | "admin", name: string, pseudonym: string) => ({
    id,
    role,
    displayName: name,
    pseudonym,
    kind: (FIXTURE_IDS as readonly string[]).includes(id) ? ("fixture" as const) : ("seed" as const),
    createdAt: created,
  });

  const master: Generated["master"] = {
    users: [
      user(MENTOR_ID, "mentor", "Bu Rina", "Mentor-1"),
      user(AUTHOR_ID, "author", "Penyusun soal", "Penyusun-1"),
      user(ADMIN_ID, "admin", "Manajemen", "Manajemen-1"),
      ...students.map((s, i) => user(s.id, "student", s.name, `S-${String(i + 1).padStart(3, "0")}`)),
      user("fix_a", "student", "Contoh A", "F-001"),
      user("fix_b", "student", "Contoh B", "F-002"),
    ],
    cohorts: [{ id: DEMO_COHORT_ID, name: "Kelas 7 Matematika", mentorId: MENTOR_ID }],
    cohortMembers: [...students.map((s) => s.id), ...FIXTURE_IDS].map((studentId) => ({
      cohortId: DEMO_COHORT_ID,
      studentId,
    })),
    guardians: students.map((s) => ({
      id: `grd_${s.id.slice(4)}`,
      studentId: s.id,
      displayName: `Wali ${s.name}`,
      contact: `wali.${s.id.slice(4)}@contoh.invalid`,
    })),
    topics: [
      { id: "math", parentId: null, level: "mapel", name: "Matematika", examWeight: 1, position: 0 },
      ...TOPICS.map((x, i) => ({
        id: x.id,
        parentId: "math",
        level: "topik" as const,
        name: x.name,
        examWeight: x.weight,
        position: i + 1,
      })),
      ...SUBTOPICS.map((x, i) => ({
        id: x.id,
        parentId: x.topicId,
        level: "subtopik" as const,
        name: x.name,
        examWeight: 1,
        position: i + 1,
      })),
    ],
    misconceptions: MISCONCEPTIONS,
    questions: [],
    options: [],
    exams: [
      ...EXAMS.map((e) => ({
        id: e.id,
        title: e.title,
        topicId: e.topicId,
        timeLimitSec: 900,
        status: "aktif" as const,
        isDemo: e.id === DEMO_EXAM_ID,
      })),
      { id: "ex_fixture", title: "Contoh artikel", topicId: "t_frac", timeLimitSec: 300, status: "draf", isDemo: false },
    ],
    examQuestions: EXAMS.flatMap((e) =>
      e.questionIds.map((questionId, i) => ({ examId: e.id, questionId, position: i + 1 })),
    ),
    sessions: [],
  };

  const fixtureBank = [
    {
      id: "q_fix_sum",
      subtopicId: "st_frac_1",
      difficulty: 1 as const,
      text: "1 + 1 = ...",
      hint: "Hitung saja.",
      explanation: "Satu ditambah satu sama dengan dua.",
      options: [
        { text: "2", tag: null },
        { text: "11", tag: "frac_add_across" },
        { text: "1", tag: "frac_denom_add" },
      ],
    },
    {
      id: "q_fix_frac",
      subtopicId: "st_frac_1",
      difficulty: 2 as const,
      text: "Hasil dari 2/3 + 1/4 adalah ...",
      hint: "Samakan penyebutnya terlebih dahulu.",
      explanation: "Penyebut 12: 8/12 + 3/12 = 11/12.",
      options: [
        { text: "11/12", tag: null },
        { text: "3/7", tag: "frac_add_across" },
        { text: "3/12", tag: "frac_no_common_denom" },
      ],
    },
  ];

  /** Option ids per question; index 0 is the keyed answer. */
  const optionIds = new Map<string, string[]>();
  const nonExamCount: Record<string, number> = {};
  const inExam = new Set(EXAMS.flatMap((e) => e.questionIds));
  for (const q of [...BANK, ...fixtureBank]) {
    const fixture = q.id.startsWith("q_fix");
    const topicId = SUBTOPICS.find((s) => s.id === q.subtopicId)!.topicId;
    let status: (typeof t.questions.$inferInsert)["status"] = "aktif";
    if (!fixture && !inExam.has(q.id)) {
      const n = (nonExamCount[topicId] = (nonExamCount[topicId] ?? 0) + 1);
      status = (["kalibrasi", "draf", "ditinjau", "pensiun", "kalibrasi"] as const)[n - 1] ?? "aktif";
    }
    master.questions.push({
      id: q.id,
      version: 1,
      topicId: q.subtopicId,
      text: q.text,
      hint: q.hint,
      explanation: q.explanation,
      difficultyAuthor: q.difficulty,
      expectedSec: EXPECTED_SEC[q.difficulty - 1],
      wordCount: wordCount(
        q.text,
        q.options.map((o) => o.text),
      ),
      status,
      isFixture: fixture,
      createdAt: created,
    });
    const ids = q.options.map(() => `opt_${chars(12).toLowerCase()}`);
    optionIds.set(q.id, ids);
    // Stored order is shuffled too, so neither id nor position hints at the key.
    for (const [position, i] of shuffle(q.options.map((_, i) => i)).entries()) {
      master.options.push({
        id: ids[i],
        questionId: q.id,
        version: 1,
        text: q.options[i].text,
        isCorrect: i === 0,
        misconceptionId: q.options[i].tag ? `mc_${q.options[i].tag}` : null,
        position,
      });
    }
  }

  const bank = new Map([...BANK, ...fixtureBank].map((q) => [q.id, q]));
  const events: Generated["events"] = [];

  // Misconception bookkeeping: background errors stay below both D4 limits.
  const tally = new Map<string, { wrong: number; tags: Map<string, number> }>();
  const tallyOf = (studentId: string, topicId: string) => {
    const key = `${studentId}:${topicId}`;
    let v = tally.get(key);
    if (!v) tally.set(key, (v = { wrong: 0, tags: new Map() }));
    return v;
  };
  const safe = (studentId: string, topicId: string, tag: string) => {
    const { wrong, tags } = tallyOf(studentId, topicId);
    const count = (tags.get(tag) ?? 0) + 1;
    return count < 3 && !(count >= 2 && count / (wrong + 1) >= 0.5);
  };
  const note = (studentId: string, topicId: string, tag: string) => {
    const v = tallyOf(studentId, topicId);
    v.wrong++;
    v.tags.set(tag, (v.tags.get(tag) ?? 0) + 1);
  };

  const used = new Map<string, number>();
  /** A wrong option index that raises no D4, or null. Spreads errors about 45/35/20 per question. */
  const safeWrong = (studentId: string, topicId: string, questionId: string, avoid: string[] = []): number | null => {
    const q = bank.get(questionId)!;
    const weights = [0.45, 0.35, 0.2];
    const pool = q.options
      .map((o, i) => ({ i, tag: o.tag!, score: ((used.get(`${questionId}:${i}`) ?? 0) + 0.5) / (weights[i - 1] ?? 0.2) }))
      .filter((o) => o.i > 0 && !avoid.includes(o.tag) && safe(studentId, topicId, o.tag))
      .sort((a, b) => a.score - b.score || a.i - b.i);
    if (!pool.length) return null;
    used.set(`${questionId}:${pool[0].i}`, (used.get(`${questionId}:${pool[0].i}`) ?? 0) + 1);
    return pool[0].i;
  };

  // A wide, even spread of ability keeps item discrimination positive.
  const levels = shuffle(students.map((_, i) => 0.52 + (0.45 * i) / (students.length - 1)));
  const ability = new Map(students.map((s, i) => [s.id, levels[i]]));
  for (const id of ["stu_raka", "stu_dinda", "stu_sari", "stu_tio"]) ability.set(id, 0.8);
  ability.set("stu_nadia", 0.92);
  ability.set("stu_ayu", 0.66);
  ability.set("stu_bagas", 0.68);
  ability.set("stu_citra", 0.6);
  ability.set("stu_bima", 0.86);
  const speed = new Map(students.map((s) => [s.id, 0.9 + rnd() * 0.2]));

  const usualSec = (studentId: string, expected: number, sd = 0.16) =>
    Math.max(0.6 * expected, expected * (speed.get(studentId) ?? 1) * Math.exp(sd * normal()));

  /** Chosen positions (in exam order) for a persona's scripted answers. */
  const pickSlots = (candidates: number[], n: number) => new Set(shuffle(candidates).slice(0, n));

  function plans(studentId: string, examId: string, sitting: number): Plan[] {
    const exam = EXAMS.find((e) => e.id === examId)!;
    const topicId = exam.topicId;
    const questions = exam.questionIds.map((id) => bank.get(id)!);
    const slots = questions.map((_, i) => i);

    let scripted = new Set<number>();
    let second = new Set<number>();
    if (studentId === "stu_raka" && topicId === "t_frac") {
      // 12 wrong over 3 sittings, 7 of them frac_add_across.
      const withTag = slots.filter((i) => questions[i].options.some((o) => o.tag === "frac_add_across"));
      scripted = pickSlots(withTag, sitting === 0 ? 3 : 2);
      second = pickSlots(
        slots.filter((i) => !scripted.has(i)),
        sitting === 0 ? 1 : 2,
      );
    }
    if ((studentId === "stu_ayu" || studentId === "stu_bagas") && topicId === "t_frac") {
      scripted = pickSlots(
        slots.filter((i) => questions[i].options.some((o) => o.tag === "frac_add_across")),
        2,
      );
    }
    if (studentId === "stu_bima" && topicId === "t_frac") {
      scripted = pickSlots(sitting === 2 ? [7, 8, 9] : [3, 4, 5, 6], 1);
      if (sitting === 1) second = pickSlots([0, 1, 2], 1);
    }
    if (studentId === "stu_sari" && topicId === "t_lin") {
      const four = shuffle(slots).slice(0, 4);
      scripted = new Set(four.slice(0, 3));
      second = new Set(four.slice(3));
    }
    if (studentId === "stu_tio" && topicId === "t_lin") scripted = pickSlots(slots, 4);
    if (studentId === "stu_citra" && topicId === "t_lin") scripted = pickSlots(slots, 7);
    const hard = slots.filter((i) => questions[i].difficulty === 3);
    if (studentId === "stu_dinda" && topicId === "t_neg") {
      scripted = pickSlots(hard, 1); // the one lucky guess
      second = pickSlots(hard, 3); // answered on the first option
    }

    return slots.map((i) => {
      const q = questions[i];
      const expected = EXPECTED_SEC[q.difficulty - 1];
      const long = q.id === LONG_QUESTION ? 3 : 1;
      const plan: Plan = { picks: [0], sec: usualSec(studentId, expected) * long, help: chance(0.05) };
      // Steep response curve: strong students are clearly more often right, so items discriminate.
      const p = 1 / (1 + Math.exp(-9 * (ability.get(studentId)! - [0.46, 0.57, 0.7][q.difficulty - 1])));
      const answerWrong = (avoid: string[] = []) => safeWrong(studentId, topicId, q.id, avoid);
      const submit = (index: number) => {
        plan.picks = [index];
        if (index > 0) note(studentId, topicId, q.options[index].tag!);
      };
      const usual = () => {
        const wrong = chance(Math.min(0.97, p)) ? null : answerWrong();
        submit(wrong ?? 0);
        if (chance(0.06)) plan.picks = [plan.picks[0] === 0 ? 1 : 0, plan.picks[0]];
      };

      if (q.id === WRONG_KEY_QUESTION) {
        // Option 1 is the truly correct answer: strong students take it and are marked wrong.
        const strong = ability.get(studentId)! >= 0.72;
        submit(strong && safe(studentId, topicId, q.options[1].tag!) ? 1 : 0);
        return plan;
      }

      if (studentId === "stu_raka" && topicId === "t_frac") {
        if (scripted.has(i)) submit(q.options.findIndex((o) => o.tag === "frac_add_across"));
        else submit(second.has(i) ? (answerWrong(["frac_add_across"]) ?? 0) : 0);
      } else if ((studentId === "stu_ayu" || studentId === "stu_bagas") && topicId === "t_frac") {
        if (scripted.has(i)) submit(q.options.findIndex((o) => o.tag === "frac_add_across"));
        else submit(0);
      } else if (studentId === "stu_bima" && topicId === "t_frac") {
        submit(scripted.has(i) || second.has(i) ? (answerWrong() ?? 0) : 0);
        plan.sec = expected * 2.3 * Math.exp(0.07 * normal());
        plan.help = i % 5 === 0;
      } else if (studentId === "stu_sari" && topicId === "t_lin") {
        const wrong = scripted.has(i) ? answerWrong() : null;
        if (scripted.has(i) && wrong !== null) {
          submit(wrong);
          plan.picks = [0, wrong === 1 ? 2 : 1, wrong];
        } else {
          submit(0);
          if (scripted.has(i) || second.has(i)) plan.picks = [0, 1, 0];
        }
      } else if (studentId === "stu_tio" && topicId === "t_lin") {
        if (scripted.has(i)) {
          submit(0);
          plan.picks = [1, 2, 0];
        } else submit(chance(0.9) ? 0 : (answerWrong() ?? 0));
      } else if (studentId === "stu_citra" && topicId === "t_lin") {
        submit(scripted.has(i) ? (answerWrong() ?? 0) : 0);
        plan.sec = usualSec(studentId, expected, 0.08) * 2.1 * long;
        plan.help = true;
      } else if (studentId === "stu_dinda" && topicId === "t_neg" && q.difficulty === 3) {
        plan.sec = expected * (0.1 + 0.06 * rnd());
        submit(scripted.has(i) ? 0 : (answerWrong() ?? 0));
        plan.displayIndex = second.has(i) ? 0 : 1 + Math.floor(rnd() * 3);
        plan.help = false;
      } else if (studentId === "stu_nadia" && topicId === "t_neg" && q.difficulty === 3) {
        plan.sec = expected * (0.1 + 0.06 * rnd());
        submit(0);
        plan.help = false;
      } else {
        usual();
      }
      return plan;
    });
  }

  let sessionNo = 0;
  function play(
    studentId: string,
    examId: string,
    startIso: string,
    steps: { questionId: string; plan: Plan }[],
    endReason: "selesai" | "ditinggalkan",
  ) {
    const sessionId = `ses_${String(++sessionNo).padStart(3, "0")}`;
    const start = Date.parse(startIso);
    let mono = 1000;
    let seq = 0;
    const push = (type: string, payload: Record<string, unknown>) => {
      const at = new Date(start + Math.round(mono)).toISOString();
      events.push({
        eventId: ulid(start + Math.round(mono)),
        sessionId,
        studentId,
        type,
        seq: ++seq,
        clientTs: at,
        monoMs: Math.round(mono),
        serverTs: at,
        appVersion: "seed",
        payload,
      });
    };
    push("session_start", { examId, mode: "latihan", timeLimitSec: 900 });
    const snapshot = steps.map(({ questionId, plan }, index) => {
      const ids = optionIds.get(questionId)!;
      const order = shuffle(ids);
      const final = ids[plan.picks[plan.picks.length - 1]];
      if (plan.displayIndex !== undefined) {
        const from = order.indexOf(final);
        const to = Math.min(plan.displayIndex, order.length - 1);
        [order[from], order[to]] = [order[to], order[from]];
      }
      mono += 600;
      push("question_shown", { questionId, questionVersion: 1, optionOrder: order, position: index + 1 });
      const shown = mono;
      const total = plan.sec * 1000;
      if (plan.help) {
        mono = shown + total * 0.2;
        push("help_opened", { questionId, helpType: "petunjuk" });
      }
      plan.picks.forEach((pick, n) => {
        mono = shown + total * (0.4 + (0.5 * (n + 1)) / plan.picks.length);
        push("option_selected", {
          questionId,
          optionId: ids[pick],
          displayIndex: order.indexOf(ids[pick]),
          selectionIndex: n + 1,
        });
      });
      mono = shown + total;
      push("answer_submitted", { questionId, optionId: final, isCorrect: plan.picks[plan.picks.length - 1] === 0 });
      return { questionId, version: 1, optionOrder: order };
    });
    mono += 500;
    push("session_end", { reason: endReason });
    master.sessions.push({
      id: sessionId,
      studentId,
      examId,
      mode: "latihan",
      source: "seed",
      timeLimitSec: 900,
      snapshot,
      startedAt: startIso,
      endedAt: new Date(start + Math.round(mono)).toISOString(),
      endReason,
    });
  }

  const at = (day: string, studentIndex: number) =>
    new Date(Date.parse(`${day}T00:00:00.000Z`) + (60 + studentIndex * 16) * 60_000).toISOString();

  students.forEach((student, s) => {
    ROUND_DAYS.forEach((day, round) => {
      const exam = EXAMS[round % 3];
      const sitting = Math.floor(round / 3);
      let steps = plans(student.id, exam.id, sitting).map((plan, i) => ({ questionId: exam.questionIds[i], plan }));
      // Fajar leaves his linear sessions early: 3 answers in total.
      const partial = student.id === "stu_fajar" && exam.id === "ex_lin_1";
      if (partial) steps = steps.slice(0, sitting === 0 ? 2 : 1);
      play(student.id, exam.id, at(day, s), steps, partial ? "ditinggalkan" : "selesai");
    });
    const third = THIRD_SITTING[student.id];
    if (third) {
      const exam = EXAMS.find((e) => e.id === third)!;
      const steps = plans(student.id, third, 2).map((plan, i) => ({ questionId: exam.questionIds[i], plan }));
      play(student.id, third, at(LAST_DAY, s), steps, "selesai");
    }
  });

  // Article pair: two green ticks, two very different paths.
  play(
    "fix_a",
    "ex_fixture",
    "2026-12-10T02:00:00.000Z",
    [{ questionId: "q_fix_sum", plan: { picks: [0], sec: 0.8 } }],
    "selesai",
  );
  play(
    "fix_b",
    "ex_fixture",
    "2026-12-10T02:00:00.000Z",
    [{ questionId: "q_fix_frac", plan: { picks: [1, 2, 0], sec: 40 } }],
    "selesai",
  );

  // Past mentor decisions on background students, so agreement figures are not empty.
  const samples: [string, string, string, "agree" | "disagree" | "wrong_label" | "done"][] = [
    ["danu", "t_frac", "D4", "agree"],
    ["eka", "t_neg", "D4", "agree"],
    ["gilang", "t_lin", "WEAK", "agree"],
    ["hana", "t_frac", "D3", "agree"],
    ["intan", "t_neg", "D1", "disagree"],
    ["joko", "t_lin", "D2", "agree"],
    ["kirana", "t_neg", "D1", "wrong_label"],
    ["lukman", "t_frac", "D4", "done"],
    ["maya", "t_lin", "D4", "agree"],
    ["nanda", "t_neg", "D3", "disagree"],
  ];
  const feedback = samples.map(([name, topicId, kind, verdict], i) => ({
    id: `fb_seed_${i + 1}`,
    signalId: `sig_${RULE_V1}_stu_${name}:${topicId}:${kind}`,
    matchKey: `stu_${name}:${topicId}:${kind}`,
    mentorId: MENTOR_ID,
    verdict,
    note: null,
    sptSnapshot: null,
    createdAt: `2026-12-0${2 + (i % 3)}T09:0${i % 10}:00.000Z`,
    revokedAt: null,
  }));

  return {
    master,
    events,
    feedback,
    rules: [
      {
        id: RULE_V1,
        label: "v1",
        config: DEFAULT_RULES,
        note: "Aturan awal",
        createdBy: ADMIN_ID,
        createdAt: created,
        activatedAt: created,
      },
    ],
  };
}
