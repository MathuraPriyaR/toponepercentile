// GET: one test question with its key, past corrections and student reports (for the "Fix the key" dialog).
// PATCH { answer, bonus, marksCorrect, marksWrong, reason, updateBank }: correct the answer key.
//   Saves the change (students see it on their result page), fixes the bank copy if asked, closes open
//   reports on this question as "fixed", and re-marks the first submitted attempts; the Staff panel then calls
//   POST /api/admin/tests/<id>/rescore until none are left (any attempt still on the old key is re-marked when opened).
import { json, fail, readJson, now } from "../../../../lib/http.js";
import { parseAnswer } from "../../../../lib/scoring.js";
import { checkKeyChange, describeKey } from "../../../../lib/key-change.js";
import { rescoreBatch } from "../../../../lib/rescore.js";

async function load(env, id) {
  return env.DB.prepare("SELECT q.*, t.title AS test_title, t.key_version AS test_key_version FROM questions q JOIN tests t ON t.id = q.test_id WHERE q.id = ?")
    .bind(Number(id)).first();
}

export async function onRequestGet({ env, params }) {
  const q = await load(env, params.id);
  if (!q) return fail(404, "Question not found.");
  const [changes, reports, count] = await Promise.all([
    env.DB.prepare("SELECT before, after, reason, changed_at FROM key_changes WHERE question_id = ? ORDER BY changed_at").bind(q.id).all(),
    env.DB.prepare(
      `SELECT r.id, r.kind, r.message, r.status, r.reply, r.created_at, r.resolved_at, u.name FROM question_reports r JOIN users u ON u.id = r.user_id
       WHERE r.question_id = ? ORDER BY r.created_at`
    ).bind(q.id).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE test_id = ? AND submitted_at IS NOT NULL").bind(q.test_id).first(),
  ]);
  const answer = parseAnswer(q);
  return json({
    question: {
      id: q.id, testId: q.test_id, testTitle: q.test_title, number: q.number, type: q.type, body: q.body,
      options: q.options ? JSON.parse(q.options) : null, answer, keyText: describeKey(q.type, answer),
      marksCorrect: q.marks_correct, marksWrong: q.marks_wrong, partial: q.partial, bonus: !!q.bonus,
      solution: q.solution, subject: q.subject, chapter: q.chapter, topic: q.topic, difficulty: q.difficulty, bankId: q.bank_id,
    },
    changes: changes.results.map((c) => ({ ...c, before: JSON.parse(c.before), after: JSON.parse(c.after) })),
    reports: reports.results, submitted: count.n,
  });
}

export async function onRequestPatch({ request, env, params, data }) {
  const q = await load(env, params.id);
  if (!q) return fail(404, "Question not found.");
  const b = await readJson(request);
  let change;
  try { change = checkKeyChange(q, b); } catch (e) { return fail(400, e.message); }
  const { before, after, reason } = change;
  const t = now();
  const bankUpdate = !!(b.updateBank && q.bank_id);
  const stmts = [
    env.DB.prepare("UPDATE questions SET answer = ?, marks_correct = ?, marks_wrong = ?, bonus = ? WHERE id = ?")
      .bind(JSON.stringify(after.answer), after.marks_correct, after.marks_wrong, after.bonus, q.id),
    env.DB.prepare("INSERT INTO key_changes (test_id, question_id, number, before, after, reason, bank_updated, changed_by, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(q.test_id, q.id, q.number, JSON.stringify(before), JSON.stringify(after), reason, bankUpdate ? 1 : 0, data.user.id, t),
    env.DB.prepare("UPDATE tests SET key_version = key_version + 1 WHERE id = ?").bind(q.test_id),
    env.DB.prepare("UPDATE question_reports SET status = 'fixed', reply = ?, resolved_by = ?, resolved_at = ? WHERE question_id = ? AND status = 'open'")
      .bind(reason, data.user.id, t, q.id),
  ];
  // A dropped question stays a normal question in the bank: only the key and marks are copied back.
  if (bankUpdate) {
    stmts.push(env.DB.prepare("UPDATE bank_questions SET answer = ?, marks_correct = ?, marks_wrong = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(after.answer), after.marks_correct, after.marks_wrong, t, q.bank_id));
  }
  await env.DB.batch(stmts);
  const progress = await rescoreBatch(env, q.test_id);
  return json({ ok: true, ...progress });
}
