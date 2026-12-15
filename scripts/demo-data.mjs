// Rich SAMPLE data for trying the student area: locally (npm run db:seed:local) and on the
// test site (npm run demo:add, see scripts/demo-site.mjs).
// Every question is a made-up [SAMPLE] arithmetic question tagged with a real syllabus topic,
// so the reports have something to show. Nothing here is a real TOP test or a real result.
import { validateTest } from "../lib/test-import.js";
import { scoreAttempt } from "../lib/scoring.js";

// Small deterministic random generator, so every seed produces the same data.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

const TOPICS = {
  Physics: ["Units and measurement", "Kinematics", "Laws of motion", "Work, energy and power", "Rotational motion", "Gravitation",
    "Thermodynamics", "Oscillations and waves", "Electrostatics", "Current electricity", "Magnetism", "Optics", "Modern physics"],
  Chemistry: ["Mole concept", "Atomic structure", "Chemical bonding", "Chemical thermodynamics", "Equilibrium", "Redox reactions",
    "Periodic table", "General organic chemistry", "Hydrocarbons", "Coordination compounds", "Electrochemistry", "Chemical kinetics"],
  Mathematics: ["Quadratic equations", "Sequences and series", "Trigonometry", "Straight lines", "Conic sections", "Limits and continuity",
    "Differentiation", "Integration", "Differential equations", "Vectors and 3D", "Probability", "Matrices and determinants"],
  Biology: ["Diversity of living world", "Cell biology", "Plant physiology", "Human physiology", "Reproduction", "Genetics",
    "Evolution", "Ecology", "Biotechnology", "Plant anatomy"],
};

function question(r, subject, topic, n, type, section, marks, partial) {
  const a = 2 + Math.floor(r() * 18), b = 2 + Math.floor(r() * 18);
  const q = { section, type, topic, subject };
  if (type === "numerical") {
    q.body = `[SAMPLE] ${topic}, question ${n}: enter the value of ${a} + ${b}.`;
    q.answer = a + b;
    q.solution = `${a} + ${b} = ${a + b}.`;
  } else if (type === "multi") {
    q.body = `[SAMPLE] ${topic}, question ${n}: which of these are even numbers?`;
    const opts = [a * 2, a * 2 + 1, b * 2, b * 2 + 1];
    q.options = opts.map(String);
    q.answer = [0, 2];
    q.solution = `${opts[0]} and ${opts[2]} are even.`;
  } else {
    const right = a * b, pos = Math.floor(r() * 4);
    const opts = [right + 1, right - 2, right + a, right + b + 3];
    opts[pos] = right;
    q.body = `[SAMPLE] ${topic}, question ${n}: what is ${a} × ${b}?`;
    q.options = opts.map(String);
    q.answer = pos;
    q.solution = `${a} × ${b} = ${right}.`;
  }
  if (marks) q.marks = marks;
  if (partial) q.partial = partial;
  return q;
}

// A full-length paper: per subject, `single` MCQs + `num` numerical (+ optional `multi`).
function fullPaper(r, { slug, title, kind = "full", minutes, subjects, single, num = 0, multi = 0, multiMarks, partial }) {
  const sections = subjects.map((s) => ({ name: s, subject: s }));
  const questions = [];
  subjects.forEach((s, si) => {
    const pool = TOPICS[s];
    let n = 0;
    const add = (type, count, marks, part) => {
      for (let i = 0; i < count; i++) questions.push(question(r, s, pool[Math.floor(r() * pool.length)], ++n, type, si, marks, part));
    };
    add("single", single); add("multi", multi, multiMarks, partial); add("numerical", num);
  });
  return { slug, title, kind, duration_min: minutes, sections, questions, instructions: "SAMPLE test made for trying the site. The questions are not real exam questions." };
}

function chapterTest(r, subject, topic, slug, count, minutes) {
  const questions = [];
  for (let i = 0; i < count; i++) questions.push(question(r, subject, topic, i + 1, i % 5 === 4 ? "numerical" : "single", 0));
  return { slug, title: `${topic} (chapter test)`, kind: "chapter", duration_min: minutes,
    sections: [{ name: subject, subject }], questions, instructions: "SAMPLE chapter test made for trying the site." };
}

// Simulates one student taking a test: skill per topic decides right, wrong or left out.
function simulate(r, questions, skill, growth) {
  const answers = {}, times = {};
  for (const q of questions) {
    const p = Math.min(0.97, Math.max(0.05, (skill[q.topic] ?? 0.55) + growth + (3 - (q.difficulty || 3)) * 0.1));
    const roll = r();
    const t = 35 + Math.floor(r() * 150);
    if (roll > 0.88 - (1 - p) * 0.2) { times[q.id] = Math.floor(t / 3); continue; } // left out
    const right = r() < p;
    const key = JSON.parse(q.answer);
    let v;
    if (q.type === "numerical") v = String(right ? key.value : key.value + 1 + Math.floor(r() * 5));
    else if (q.type === "multi") v = right ? key : (r() < 0.5 ? [key[0]] : [key[0], 1]);
    else v = right ? key[0] : (key[0] + 1 + Math.floor(r() * 3)) % JSON.parse(q.options).length;
    answers[q.id] = { v, r: r() < 0.08 };
    times[q.id] = right ? t : Math.floor(t * 1.4);
  }
  return { answers, times };
}

// base: first ids to use (so demo rows never clash with real ones); domain: classmates' email domain;
// slugPrefix / titleSuffix mark the series as demo data on a shared database.
export function demoSql({ q, now, studentEmail, base = {}, domain = "local.test", slugPrefix = "", titleSuffix = "" }) {
  const r = rng(20270401);
  const sql = [];
  const DAY = 86400;
  const S0 = base.series ?? 1;
  let qid = base.question ?? 10000, tid = base.test ?? 100;
  const levelOf = rng(4242);

  const series = [
    { id: S0 + 1, slug: "jee-main-mocks", title: "JEE Main 2027: full-length mocks", exam: "JEE_MAIN" },
    { id: S0 + 2, slug: "jee-main-chapters", title: "JEE Main 2027: chapter tests", exam: "JEE_MAIN" },
    { id: S0 + 3, slug: "neet-mocks", title: "NEET 2027: full-length mocks", exam: "NEET" },
    { id: S0 + 4, slug: "neet-chapters", title: "NEET 2027: chapter tests", exam: "NEET" },
    { id: S0 + 5, slug: "jee-adv-mocks", title: "JEE Advanced 2027: mocks", exam: "JEE_ADV" },
  ];
  const [JM, JC, NM, NC, JA] = series.map((x) => x.id);
  for (const s of series) {
    sql.push(`INSERT INTO series (id, slug, title, exam, description, created_at) VALUES (${s.id}, ${q(slugPrefix + s.slug)}, ${q(s.title + titleSuffix)}, ${q(s.exam)}, 'SAMPLE series for trying the site. Not real tests or real results.', ${now});`);
  }
  // Demo tests are shown as already checked, so the staff view looks like a normal running series.
  const checklist = JSON.stringify({ key: true, blind: true, novelty: true, dryrun: true, target: 3, graded: 3, by: "Demo data", at: now, byUser: null });

  // tests: [seriesId, exam, raw test, opens_at, closes_at]
  const tests = [];
  for (let i = 1; i <= 6; i++) tests.push([JM, "JEE_MAIN", fullPaper(r, { slug: `mock-${i}`, title: `JEE Main Mock ${i}`, minutes: 180,
    subjects: ["Physics", "Chemistry", "Mathematics"], single: 20, num: 5 }), i === 6 ? now + 9 * DAY : null, null]);
  const jeeChapters = [["Physics", "Kinematics"], ["Physics", "Laws of motion"], ["Physics", "Electrostatics"], ["Physics", "Current electricity"],
    ["Chemistry", "Mole concept"], ["Chemistry", "Chemical bonding"], ["Chemistry", "Equilibrium"], ["Chemistry", "General organic chemistry"],
    ["Mathematics", "Quadratic equations"], ["Mathematics", "Trigonometry"], ["Mathematics", "Limits and continuity"], ["Mathematics", "Integration"]];
  jeeChapters.forEach(([s, t], i) => tests.push([JC, "JEE_MAIN", chapterTest(r, s, t, `ch-${i + 1}`, 15, 30), null, i === 11 ? now - 5 * DAY : null]));
  for (let i = 1; i <= 3; i++) tests.push([NM, "NEET", fullPaper(r, { slug: `mock-${i}`, title: `NEET Mock ${i}`, minutes: 180,
    subjects: ["Physics", "Chemistry", "Biology"], single: 30 }), null, null]);
  const neetChapters = [["Biology", "Genetics"], ["Biology", "Human physiology"], ["Biology", "Ecology"], ["Biology", "Cell biology"],
    ["Physics", "Optics"], ["Physics", "Modern physics"], ["Chemistry", "Periodic table"], ["Chemistry", "Hydrocarbons"]];
  neetChapters.forEach(([s, t], i) => tests.push([NC, "NEET", chapterTest(r, s, t, `ch-${i + 1}`, 20, 25), null, null]));
  tests.push([JA, "JEE_ADV", fullPaper(r, { slug: "mock-1-paper-1", title: "JEE Advanced Mock 1, Paper 1", minutes: 180,
    subjects: ["Physics", "Chemistry", "Mathematics"], single: 4, multi: 4, num: 6, multiMarks: [4, -2], partial: "jee_adv" }), null, null]);

  const rows = []; // { id, seriesId, kind, questions (db shape), sections, duration }
  for (const [seriesId, exam, raw, opens, closes] of tests) {
    const t = validateTest(raw, exam);
    const id = ++tid;
    sql.push(`INSERT INTO tests (id, series_id, slug, title, kind, duration_min, instructions, sections, opens_at, closes_at, published, checklist, created_at)
      VALUES (${id}, ${seriesId}, ${q(t.slug)}, ${q(t.title)}, ${q(t.kind)}, ${t.duration_min}, ${q(t.instructions)}, ${q(JSON.stringify(t.sections))}, ${q(opens)}, ${q(closes)}, 1, ${q(checklist)}, ${now - 120 * DAY});`);
    const qs = t.questions.map((x) => {
      // Levels 1–5, mostly 2–4, like a real paper.
      const lv = [1, 2, 2, 3, 3, 3, 4, 4, 5][Math.floor(levelOf() * 9)];
      const row = { id: ++qid, test_id: id, section: x.section, number: x.number, type: x.type, options: x.options && JSON.stringify(x.options),
        answer: JSON.stringify(x.answer), marks_correct: x.marks_correct, marks_wrong: x.marks_wrong, partial: x.partial, subject: x.subject, topic: x.topic, difficulty: lv };
      sql.push(`INSERT INTO questions (id, test_id, section, number, type, body, options, answer, marks_correct, marks_wrong, partial, subject, topic, solution, image, difficulty)
        VALUES (${row.id}, ${id}, ${x.section}, ${x.number}, ${q(x.type)}, ${q(x.body)}, ${q(row.options)}, ${q(row.answer)}, ${x.marks_correct}, ${x.marks_wrong}, ${q(x.partial)}, ${q(x.subject)}, ${q(x.topic)}, ${q(x.solution)}, NULL, ${lv});`);
      return row;
    });
    rows.push({ id, seriesId, kind: t.kind, questions: qs, sections: t.sections, duration: t.duration_min });
  }

  // Sample classmates, so batch averages appear (shown only when 3+ students took a test).
  const mates = ["Demo Classmate A", "Demo Classmate B", "Demo Classmate C", "Demo Classmate D", "Demo Classmate E"];
  mates.forEach((name, i) => {
    sql.push(`INSERT INTO users (email, name, class, email_verified, status, role, parent_email, parent_consent_at, welcomed_at, created_at)
      VALUES ('demo${i + 1}@${domain}', ${q(name)}, 'Class 12', 1, 'approved', 'student', 'parent@${domain}', ${now}, ${now}, ${now});`);
  });
  const userId = (email) => `(SELECT id FROM users WHERE email = ${q(email)})`;
  for (const s of series) sql.push(`INSERT INTO grants (user_id, series_id, granted_at) VALUES (${userId(studentEmail)}, ${s.id}, ${now});`);
  mates.forEach((_, i) => [JM, JC, NM, NC].forEach((sid) => sql.push(`INSERT INTO grants (user_id, series_id, granted_at) VALUES (${userId(`demo${i + 1}@${domain}`)}, ${sid}, ${now});`)));

  const skillFor = (seed, base) => {
    const rr = rng(seed), out = {};
    for (const list of Object.values(TOPICS)) for (const t of list) out[t] = base + (rr() - 0.5) * 0.5;
    return out;
  };
  const mySkill = skillFor(7, 0.6);
  // A few clear weak spots and strengths for the sample student.
  Object.assign(mySkill, { "Electrostatics": 0.3, "Integration": 0.32, "Equilibrium": 0.35, "Genetics": 0.38, "Kinematics": 0.85, "Mole concept": 0.82, "Quadratic equations": 0.86 });

  let aid = base.attempt ?? 500;
  const attempt = (email, test, skill, growth, daysAgo, inProgress) => {
    const { answers, times } = simulate(r, test.questions, skill, growth);
    const started = now - daysAgo * DAY - 4 * 3600;
    const used = Object.values(times).reduce((a, b) => a + b, 0);
    if (inProgress) {
      const keep = Object.fromEntries(Object.entries(answers).slice(0, 18));
      const keepT = Object.fromEntries(Object.entries(times).slice(0, 18));
      sql.push(`INSERT INTO attempts (id, user_id, test_id, started_at, deadline, answers, times)
        VALUES (${++aid}, ${userId(email)}, ${test.id}, ${now - 40 * 60}, ${now - 40 * 60 + test.duration * 60}, ${q(JSON.stringify(keep))}, ${q(JSON.stringify(keepT))});`);
      return;
    }
    const res = scoreAttempt(test.questions, answers, test.sections);
    const submitted = started + Math.min(test.duration * 60, used + 120);
    sql.push(`INSERT INTO attempts (id, user_id, test_id, started_at, deadline, submitted_at, answers, times, score, max_score, breakdown)
      VALUES (${++aid}, ${userId(email)}, ${test.id}, ${started}, ${started + test.duration * 60}, ${submitted}, ${q(JSON.stringify(answers))}, ${q(JSON.stringify(times))}, ${res.score}, ${res.max}, ${q(JSON.stringify(res))});`);
  };

  const byId = (id) => rows.find((x) => x.id === id);
  const jeeMocks = rows.filter((x) => x.seriesId === JM), jeeCh = rows.filter((x) => x.seriesId === JC);
  const neetMocks = rows.filter((x) => x.seriesId === NM), neetCh = rows.filter((x) => x.seriesId === NC);

  // The sample student: JEE Main mocks 1–4 done (improving), mock 5 in progress, mock 6 opens later;
  // 8 of 12 JEE chapter tests; NEET mock 1 and 3 NEET chapter tests; JEE Advanced not started.
  [0, 1, 2, 3].forEach((i) => attempt(studentEmail, jeeMocks[i], mySkill, i * 0.05, 80 - i * 18));
  attempt(studentEmail, jeeMocks[4], mySkill, 0.2, 0, true);
  [0, 1, 2, 4, 5, 6, 8, 9].forEach((i, k) => attempt(studentEmail, jeeCh[i], mySkill, 0.02 * k, 75 - k * 8));
  attempt(studentEmail, neetMocks[0], mySkill, 0, 30);
  [0, 1, 4].forEach((i, k) => attempt(studentEmail, neetCh[i], mySkill, 0, 28 - k * 6));

  mates.forEach((_, m) => {
    const email = `demo${m + 1}@${domain}`, sk = skillFor(100 + m, 0.45 + m * 0.07);
    [0, 1, 2, 3].forEach((i) => attempt(email, jeeMocks[i], sk, i * 0.03, 80 - i * 18 + m));
    [0, 1, 2, 4, 5].forEach((i) => attempt(email, jeeCh[i], sk, 0, 70 - i * 6));
    attempt(email, neetMocks[0], sk, 0, 31);
  });
  void byId;
  return sql;
}
