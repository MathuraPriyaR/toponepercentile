// Checks the rows of a TOP question sheet and turns them into question-bank records.
// Every problem is reported with its Excel row and column, so the coach can fix the sheet in one go.
import { EXAMS, CLASSES, SUBJECTS, TYPES, OPTION_LETTERS, HEAD_KEYS, TEST_KEYS, norm } from "./sheet-format.js";

// Usual marking per exam: [correct, wrong].
export const DEFAULT_MARKS = {
  JEE_MAIN: { single: [4, -1], multi: [4, -1], numerical: [4, 0] },
  JEE_ADV: { single: [3, -1], multi: [4, -2], numerical: [4, 0] },
  NEET: { single: [4, -1], multi: [4, -1], numerical: [4, 0] },
  CBSE: { single: [1, 0], multi: [1, 0], numerical: [1, 0] },
  ISC: { single: [1, 0], multi: [1, 0], numerical: [1, 0] },
  ICSE: { single: [1, 0], multi: [1, 0], numerical: [1, 0] },
};
// Which bank exams fit a test series' exam pattern.
export const SERIES_EXAMS = { JEE_MAIN: ["JEE_MAIN"], JEE_ADV: ["JEE_ADV", "JEE_MAIN"], NEET: ["NEET"], BOARDS: ["CBSE", "ISC", "ICSE"] };

const pick = (list, v) => list.find((x) => x.toLowerCase() === String(v ?? "").trim().toLowerCase());
const blank = (v) => v === null || v === undefined || String(v).trim() === "";
const str = (v) => (blank(v) ? "" : String(v).trim());
const num = (v) => (blank(v) ? NaN : Number(String(v).trim().replace(/^\+/, "").replace(/[−–]/, "-")));

// Rename sheet headings to field keys ("Option A" → "A"); unknown columns are ignored.
export function keyRows(rows) {
  return rows.map((r) => {
    const o = { __row: r.__row };
    for (const [h, v] of Object.entries(r)) {
      if (h === "__row") continue;
      const k = HEAD_KEYS[norm(h)];
      if (k) o[k] = v;
    }
    return o;
  });
}

export function validateRows(input) {
  const rows = keyRows(input || []);
  const errors = [], questions = [], seenIds = new Map();
  if (!rows.length) errors.push({ row: null, column: null, message: "The Questions sheet has no questions." });
  if (rows.length > 1000) errors.push({ row: null, column: null, message: "Upload at most 1000 questions at a time." });
  rows.slice(0, 1000).forEach((r) => {
    const row = r.__row, bad = (column, message) => errors.push({ row, column, message });
    const q = { row };
    q.ext_id = str(r.qid).slice(0, 60) || null;
    if (q.ext_id) {
      if (seenIds.has(q.ext_id)) bad("Q ID", `Same Q ID as row ${seenIds.get(q.ext_id)}.`);
      seenIds.set(q.ext_id, row);
    }
    const examName = pick(Object.keys(EXAMS), r.exam);
    if (blank(r.exam)) bad("Exam", "Missing."); else if (!examName) bad("Exam", `"${str(r.exam)}" isn't one of ${Object.keys(EXAMS).join(", ")}.`);
    q.exam = examName ? EXAMS[examName] : null;
    const cls = pick(CLASSES, typeof r.class === "number" ? String(r.class) : str(r.class).replace(/^class\s*/i, ""));
    if (blank(r.class)) bad("Class", "Missing."); else if (!cls) bad("Class", `"${str(r.class)}" isn't one of ${CLASSES.join(", ")}.`);
    q.class = cls || null;
    q.subject = pick(SUBJECTS, r.subject) || str(r.subject).slice(0, 40);
    if (!q.subject) bad("Subject", "Missing.");
    q.chapter = str(r.chapter).slice(0, 80);
    if (!q.chapter) bad("Chapter", "Missing.");
    q.topic = str(r.topic).slice(0, 80);
    const d = num(r.difficulty);
    if (blank(r.difficulty)) bad("Difficulty", "Missing (1 to 5)."); else if (!Number.isInteger(d) || d < 1 || d > 5) bad("Difficulty", `Must be a whole number from 1 to 5, not "${str(r.difficulty)}".`);
    q.difficulty = Number.isInteger(d) ? d : null;
    const typeName = pick(Object.keys(TYPES), r.type);
    if (blank(r.type)) bad("Type", "Missing."); else if (!typeName) bad("Type", `"${str(r.type)}" isn't Single, Multiple or Numerical.`);
    q.type = typeName ? TYPES[typeName] : null;
    q.body = str(r.question);
    if (!q.body) bad("Question", "Missing.");
    else if (/^\[EXAMPLE\]/i.test(q.body)) bad("Question", "This is the template's example row: delete it.");

    // Options: A, B, … with no gaps.
    const opts = OPTION_LETTERS.map((L) => str(r[L]));
    const last = opts.reduce((m, v, i) => (v ? i : m), -1);
    q.options = null;
    if (q.type === "single" || q.type === "multi") {
      const used = opts.slice(0, last + 1);
      if (used.length < 2) bad("Option A", "Single and Multiple questions need at least options A and B.");
      else if (used.some((v) => !v)) bad("Option " + OPTION_LETTERS[used.findIndex((v) => !v)], "Empty option between filled ones.");
      else q.options = used;
    } else if (q.type === "numerical" && last >= 0) bad("Option A", "Numerical questions have no options; clear the option cells or change the Type.");

    // Answer
    q.answer = null;
    if (blank(r.answer)) bad("Answer", "Missing.");
    else if (q.type === "numerical") {
      const v = num(r.answer), tol = blank(r.tolerance) ? 0 : num(r.tolerance);
      if (!Number.isFinite(v)) bad("Answer", `A Numerical answer must be a number, not "${str(r.answer)}".`);
      else if (!Number.isFinite(tol) || tol < 0) bad("Tolerance", "Must be a number of 0 or more.");
      else q.answer = { value: v, tol };
    } else if (q.type) {
      const letters = str(r.answer).toUpperCase().replace(/[\s,;/&]+|AND/g, "").split("");
      const idx = letters.map((L) => OPTION_LETTERS.indexOf(L));
      if (!letters.length || idx.some((i) => i < 0)) bad("Answer", `Use option letters, e.g. C${q.type === "multi" ? " or A,C" : ""}; "${str(r.answer)}" isn't valid.`);
      else if (q.options && idx.some((i) => i >= q.options.length)) bad("Answer", `${letters.find((L, j) => idx[j] >= q.options.length)} isn't one of the options.`);
      else if (q.type === "single" && new Set(idx).size !== 1) bad("Answer", "A Single question has exactly one correct option. Use Type = Multiple for more.");
      else q.answer = [...new Set(idx)].sort((a, b) => a - b);
    }

    // Marks (default from the exam's pattern)
    const def = q.exam && q.type ? DEFAULT_MARKS[q.exam][q.type] : [4, -1];
    const mp = blank(r.marks_plus) ? def[0] : num(r.marks_plus);
    let mm = blank(r.marks_minus) ? def[1] : num(r.marks_minus);
    if (!Number.isFinite(mp) || mp <= 0) bad("Marks +", "Must be a number above 0.");
    if (!Number.isFinite(mm)) bad("Marks −", "Must be a number, e.g. -1 or 0.");
    else if (mm > 0) mm = -mm; // "1" in the minus column means −1
    q.marks_correct = mp; q.marks_wrong = mm;
    q.partial = q.exam === "JEE_ADV" && q.type === "multi" ? "jee_adv" : null;
    q.solution = str(r.solution);
    q.image = str(r.image) || null;
    if (q.image && !/^[\w.-]{1,80}$/.test(q.image)) bad("Image", "Use a plain file name like q14.png (letters, numbers, dot, dash).");
    q.source = str(r.source).slice(0, 120);
    questions.push(q);
  });
  return { questions, errors };
}

// Excel dates arrive as day numbers (e.g. 46762.375) or as text; both are read as India time.
export function toTime(v) {
  if (blank(v)) return null;
  if (typeof v === "number") return Math.round((v - 25569) * 86400 - 5.5 * 3600);
  const s = String(v).trim();
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(s);
  const t = Date.parse(hasZone ? s : s.replace(" ", "T") + (/\d\d:\d\d/.test(s) ? "" : "T00:00") + "+05:30");
  return Number.isNaN(t) ? NaN : Math.floor(t / 1000);
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "test";

// The optional "Test" sheet: label/value pairs.
export function validateTestSheet(cells) {
  const errors = [], t = {};
  for (const r of cells || []) {
    if (!r || blank(r[0])) continue;
    const k = TEST_KEYS[norm(r[0])];
    if (k) t[k] = r[1];
  }
  const bad = (column, message) => errors.push({ row: null, sheet: "Test", column, message });
  const out = { title: str(t.title).slice(0, 120) };
  if (!out.title) bad("Title", "Missing.");
  const kind = str(t.kind).toLowerCase();
  out.kind = !kind || kind.startsWith("full") ? "full" : kind.startsWith("chapter") ? "chapter" : null;
  if (!out.kind) bad("Test type", 'Use "Full length" or "Chapter test".');
  out.duration_min = num(t.duration);
  if (!Number.isInteger(out.duration_min) || out.duration_min < 1 || out.duration_min > 600) bad("Duration (minutes)", "A whole number of minutes from 1 to 600.");
  out.opens_at = toTime(t.opens); out.closes_at = toTime(t.closes);
  if (Number.isNaN(out.opens_at)) bad("Opens at", "Not a date and time I can read, e.g. 2027-01-10 09:00.");
  if (Number.isNaN(out.closes_at)) bad("Closes at", "Not a date and time I can read.");
  if (out.opens_at && out.closes_at && out.closes_at <= out.opens_at) bad("Closes at", "Must be after Opens at.");
  out.instructions = str(t.instructions);
  out.slug = slugify(out.title);
  return { test: out, errors };
}

// Bank questions (rows from bank_questions, or validated sheet rows with ids) → a test for lib/import-db.js.
export function testFromBank(meta, bankQs) {
  const subjects = [];
  bankQs.forEach((q) => { if (!subjects.includes(q.subject)) subjects.push(q.subject); });
  // Keep each subject's questions together, in their original order.
  const ordered = subjects.flatMap((s) => bankQs.filter((q) => q.subject === s));
  return {
    slug: meta.slug, title: meta.title, kind: meta.kind || "full", duration_min: meta.duration_min,
    instructions: meta.instructions || "", opens_at: meta.opens_at || null, closes_at: meta.closes_at || null,
    sections: subjects.map((s) => ({ name: s, subject: s })),
    questions: ordered.map((q, i) => ({
      section: subjects.indexOf(q.subject), number: i + 1, type: q.type, body: q.body,
      options: typeof q.options === "string" ? JSON.parse(q.options) : q.options,
      answer: typeof q.answer === "string" ? JSON.parse(q.answer) : q.answer,
      marks_correct: q.marks_correct, marks_wrong: q.marks_wrong, partial: q.partial || null,
      subject: q.subject, topic: q.topic || q.chapter, solution: q.solution || "",
      image: q.image ? `bank/${q.id}/${q.image}` : null,
      bank_id: q.id, chapter: q.chapter, difficulty: q.difficulty, class: q.class,
    })),
  };
}
