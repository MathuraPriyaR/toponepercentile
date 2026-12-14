// Question-bank database helpers shared by the /api/admin/bank endpoints.
import { now } from "./http.js";
import { importTest } from "./import-db.js";
import { testFromBank, SERIES_EXAMS } from "./bank-import.js";
import { HttpError } from "./http.js";

export const bodyKey = (exam, body) => exam + "|" + String(body).toLowerCase().replace(/\s+/g, " ").trim().slice(0, 400);

// D1 allows at most 100 bound values per statement: look things up in slices.
async function inSlices(db, sql, values, size = 90) {
  const out = [];
  for (let i = 0; i < values.length; i += size) {
    const part = values.slice(i, i + size);
    const { results } = await db.prepare(sql.replace("(?)", "(" + part.map(() => "?").join(",") + ")")).bind(...part).all();
    out.push(...results);
  }
  return out;
}

// Which sheet rows update an existing bank question (same Q ID, or same exam + text) and which are new.
export async function matchExisting(db, questions) {
  const ids = questions.map((q) => q.ext_id).filter(Boolean);
  const keys = questions.map((q) => bodyKey(q.exam, q.body));
  const byExt = new Map((ids.length ? await inSlices(db, "SELECT id, ext_id FROM bank_questions WHERE ext_id IN (?)", ids) : []).map((r) => [r.ext_id, r.id]));
  const byBody = new Map((await inSlices(db, "SELECT id, body_key FROM bank_questions WHERE body_key IN (?)", keys)).map((r) => [r.body_key, r.id]));
  return questions.map((q, i) => (q.ext_id && byExt.get(q.ext_id)) || byBody.get(keys[i]) || null);
}

// Insert or update every question; returns the bank ids in sheet order.
export async function saveQuestions(db, questions, userId) {
  const existing = await matchExisting(db, questions);
  const t = now();
  const stmts = questions.map((q, i) => {
    const vals = [q.ext_id, q.exam, q.class, q.subject, q.chapter, q.topic, q.difficulty, q.type, q.body, bodyKey(q.exam, q.body),
      q.options ? JSON.stringify(q.options) : null, JSON.stringify(q.answer), q.marks_correct, q.marks_wrong, q.partial, q.solution, q.image, q.source];
    if (existing[i]) return db.prepare(
      `UPDATE bank_questions SET ext_id = COALESCE(?, ext_id), exam = ?, class = ?, subject = ?, chapter = ?, topic = ?, difficulty = ?, type = ?, body = ?, body_key = ?,
         options = ?, answer = ?, marks_correct = ?, marks_wrong = ?, partial = ?, solution = ?, image = ?, source = ?, updated_at = ? WHERE id = ? RETURNING id`
    ).bind(...vals, t, existing[i]);
    return db.prepare(
      `INSERT INTO bank_questions (ext_id, exam, class, subject, chapter, topic, difficulty, type, body, body_key, options, answer, marks_correct, marks_wrong, partial, solution, image, source,
         created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
    ).bind(...vals, userId || null, t, t);
  });
  const ids = [];
  for (let i = 0; i < stmts.length; i += 100) {
    const res = await db.batch(stmts.slice(i, i + 100));
    res.forEach((r) => ids.push(r.results[0].id));
  }
  return { ids, updated: existing.filter(Boolean).length };
}

export async function loadBank(db, ids) {
  const rows = await inSlices(db, "SELECT * FROM bank_questions WHERE id IN (?)", ids);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(Number(id))).filter(Boolean);
}

// Make a test in a series from bank questions (unpublished). Picks a free slug from the title.
export async function buildTest(db, seriesId, meta, ids) {
  const series = await db.prepare("SELECT * FROM series WHERE id = ?").bind(Number(seriesId)).first();
  if (!series) throw new HttpError(404, "Choose a test series first.");
  const qs = await loadBank(db, ids);
  if (!qs.length) throw new HttpError(400, "Pick at least one question.");
  if (qs.length > 300) throw new HttpError(400, "A test can have at most 300 questions.");
  const fits = SERIES_EXAMS[series.exam];
  const off = fits ? qs.filter((q) => !fits.includes(q.exam)) : [];
  if (off.length) throw new HttpError(400, `${off.length} question${off.length === 1 ? " is" : "s are"} not for ${series.title}'s exam pattern (${series.exam.replace("_", " ")}).`);
  let slug = meta.slug || "test", n = 1;
  while (await db.prepare("SELECT 1 FROM tests WHERE series_id = ? AND slug = ?").bind(series.id, slug).first()) slug = `${meta.slug}-${++n}`;
  const t = testFromBank({ ...meta, slug }, qs);
  const testId = await importTest(db, series.id, t);
  return { testId, slug, questions: t.questions.length, series: series.title };
}

export { inSlices };
