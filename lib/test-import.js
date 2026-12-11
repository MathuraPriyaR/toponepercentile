// Validates a test JSON file (see tests/fixtures/sample-test.json) and turns it into rows.
// Throws an Error with a readable message on the first problem found.

const EXAMS = ["JEE_MAIN", "JEE_ADV", "NEET", "BOARDS", "OLYMPIAD", "OTHER"];
const DEFAULT_MARKS = {
  JEE_MAIN: { single: [4, -1], multi: [4, -1], numerical: [4, 0] },
  JEE_ADV: { single: [3, -1], multi: [4, -2], numerical: [4, 0] },
  NEET: { single: [4, -1], multi: [4, -1], numerical: [4, 0] },
};

const slugOk = (s) => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,60}$/.test(s);
const toTime = (v, what) => {
  if (v === undefined || v === null || v === "") return null;
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new Error(`${what} is not a valid date: ${v}`);
  return Math.floor(t / 1000);
};

export function validateTest(input, exam = "JEE_MAIN") {
  const t = input || {};
  const where = (i) => `Question ${i + 1}`;
  if (!slugOk(t.slug)) throw new Error("slug must be lowercase letters, numbers and dashes (e.g. mock-01).");
  if (!t.title || typeof t.title !== "string") throw new Error("title is required.");
  const duration = Number(t.duration_min);
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) throw new Error("duration_min must be 1–600 minutes.");
  const kind = t.kind === undefined ? "full" : t.kind;
  if (!["full", "chapter"].includes(kind)) throw new Error('kind must be "full" or "chapter".');
  if (!Array.isArray(t.sections) || !t.sections.length) throw new Error("sections must list at least one section.");
  const sections = t.sections.map((s, i) => {
    if (!s || !s.name) throw new Error(`Section ${i + 1} needs a name.`);
    return { name: String(s.name).slice(0, 80), subject: String(s.subject || "").slice(0, 40) };
  });
  if (!Array.isArray(t.questions) || !t.questions.length) throw new Error("questions must list at least one question.");
  if (t.questions.length > 300) throw new Error("A test can have at most 300 questions.");

  const defaults = DEFAULT_MARKS[exam] || DEFAULT_MARKS.JEE_MAIN;
  const questions = t.questions.map((q, i) => {
    const w = where(i);
    const section = Number(q.section ?? 0);
    if (!Number.isInteger(section) || !sections[section]) throw new Error(`${w}: section must be 0–${sections.length - 1}.`);
    if (!["single", "multi", "numerical"].includes(q.type)) throw new Error(`${w}: type must be single, multi or numerical.`);
    if (!q.body || typeof q.body !== "string") throw new Error(`${w}: body (the question text) is required.`);
    let options = null, answer;
    if (q.type === "numerical") {
      const a = typeof q.answer === "object" && !Array.isArray(q.answer) ? q.answer : { value: q.answer };
      if (!Number.isFinite(Number(a.value))) throw new Error(`${w}: numerical answer must be a number.`);
      answer = { value: Number(a.value), tol: Number(a.tol || 0) };
    } else {
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) throw new Error(`${w}: needs 2–6 options.`);
      options = q.options.map(String);
      const a = Array.isArray(q.answer) ? q.answer : [q.answer];
      if (!a.length || a.some((x) => !Number.isInteger(x) || x < 0 || x >= options.length))
        throw new Error(`${w}: answer must be option numbers counted from 0 (0–${options.length - 1}).`);
      if (q.type === "single" && a.length !== 1) throw new Error(`${w}: a single-answer question needs exactly one answer.`);
      answer = [...new Set(a)];
    }
    const marks = Array.isArray(q.marks) ? q.marks : defaults[q.type];
    if (marks.length !== 2 || !marks.every((m) => Number.isFinite(Number(m)))) throw new Error(`${w}: marks must be [correct, wrong], e.g. [4, -1].`);
    if (q.partial && q.partial !== "jee_adv") throw new Error(`${w}: partial can only be "jee_adv".`);
    if (q.image && !/^[\w.-]{1,80}$/.test(q.image)) throw new Error(`${w}: image must be a plain file name like q1.png.`);
    return {
      section, number: i + 1, type: q.type, body: q.body, options, answer,
      marks_correct: Number(marks[0]), marks_wrong: Number(marks[1]),
      partial: q.partial || (exam === "JEE_ADV" && q.type === "multi" ? "jee_adv" : null),
      subject: String(q.subject || sections[section].subject || "").slice(0, 40),
      topic: String(q.topic || "").slice(0, 80),
      solution: String(q.solution || ""),
      image: q.image || null,
    };
  });

  return {
    slug: t.slug, title: String(t.title).slice(0, 120), kind, duration_min: duration,
    instructions: String(t.instructions || ""), sections,
    opens_at: toTime(t.opens_at, "opens_at"), closes_at: toTime(t.closes_at, "closes_at"),
    questions,
  };
}

export function validateSeries(s) {
  if (!s || !slugOk(s.slug)) throw new Error("Series slug must be lowercase letters, numbers and dashes.");
  if (!s.title) throw new Error("Series title is required.");
  if (!EXAMS.includes(s.exam)) throw new Error(`Exam must be one of ${EXAMS.join(", ")}.`);
  return { slug: s.slug, title: String(s.title).slice(0, 120), exam: s.exam, description: String(s.description || "").slice(0, 500) };
}
