// Writes a validated test (from lib/test-import.js) into D1 in one batch.
import { now } from "./http.js";

export async function importTest(db, seriesId, t, replaceId) {
  const stmts = [];
  if (replaceId) {
    stmts.push(db.prepare("DELETE FROM questions WHERE test_id = ?").bind(replaceId));
    stmts.push(db.prepare(
      "UPDATE tests SET title = ?, kind = ?, duration_min = ?, instructions = ?, sections = ?, opens_at = ?, closes_at = ?, checklist = '{}', published = 0 WHERE id = ?"
    ).bind(t.title, t.kind || "full", t.duration_min, t.instructions, JSON.stringify(t.sections), t.opens_at, t.closes_at, replaceId));
  }
  let testId = replaceId;
  if (!testId) {
    const row = await db.prepare(
      "INSERT INTO tests (series_id, slug, title, kind, duration_min, instructions, sections, opens_at, closes_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id"
    ).bind(seriesId, t.slug, t.title, t.kind || "full", t.duration_min, t.instructions, JSON.stringify(t.sections), t.opens_at, t.closes_at, now()).first();
    testId = row.id;
  }
  for (const q of t.questions) {
    stmts.push(db.prepare(
      `INSERT INTO questions (test_id, section, number, type, body, options, answer, marks_correct, marks_wrong, partial, subject, topic, solution, image,
         bank_id, chapter, difficulty, class)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(testId, q.section, q.number, q.type, q.body, q.options ? JSON.stringify(q.options) : null, JSON.stringify(q.answer),
      q.marks_correct, q.marks_wrong, q.partial, q.subject, q.topic, q.solution, q.image,
      q.bank_id ?? null, q.chapter || "", q.difficulty ?? null, q.class ?? null));
  }
  await db.batch(stmts);
  return testId;
}
