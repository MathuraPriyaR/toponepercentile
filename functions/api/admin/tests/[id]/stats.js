// GET: question-by-question statistics for one test (students only; staff previews are left out),
// with automatic flags and the number of open student reports per question.
import { json, fail } from "../../../../../lib/http.js";
import { loadQuestions } from "../../../../../lib/tests.js";
import { itemStats } from "../../../../../lib/item-stats.js";
import { describeKey } from "../../../../../lib/key-change.js";
import { parseAnswer } from "../../../../../lib/scoring.js";

export async function onRequestGet({ env, params }) {
  const test = await env.DB.prepare("SELECT id, title, sections FROM tests WHERE id = ?").bind(Number(params.id)).first();
  if (!test) return fail(404, "Test not found.");
  const questions = await loadQuestions(env, test.id);
  const { results: rows } = await env.DB.prepare(
    `SELECT a.answers, a.times FROM attempts a JOIN users u ON u.id = a.user_id
     WHERE a.test_id = ? AND a.submitted_at IS NOT NULL AND u.role = 'student'`
  ).bind(test.id).all();
  const { results: reports } = await env.DB.prepare(
    "SELECT question_id, COUNT(*) AS n FROM question_reports WHERE test_id = ? AND status = 'open' GROUP BY question_id"
  ).bind(test.id).all();
  const { results: changes } = await env.DB.prepare("SELECT question_id, COUNT(*) AS n FROM key_changes WHERE test_id = ? GROUP BY question_id").bind(test.id).all();
  const stats = itemStats(questions, rows.map((r) => ({ answers: JSON.parse(r.answers || "{}"), times: JSON.parse(r.times || "{}") })));
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  stats.items.forEach((it) => {
    const q = byId[it.id];
    it.body = q.body.length > 140 ? q.body.slice(0, 139) + "…" : q.body;
    it.answer = parseAnswer(q);
    it.keyText = describeKey(q.type, it.answer);
    it.openReports = reports.find((r) => r.question_id === it.id)?.n || 0;
    it.corrections = changes.find((c) => c.question_id === it.id)?.n || 0;
  });
  return json({ test: { id: test.id, title: test.title, sections: JSON.parse(test.sections) }, ...stats });
}
