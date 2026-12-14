// POST /api/admin/bank/pick { seriesId, exam, class?, subject?, chapters?: [], counts: { "1": n, ..., "5": n } }
// Picks questions at random, preferring ones never used in that series, then ones used least overall.
import { json, fail, readJson } from "../../../../lib/http.js";

export async function onRequestPost({ request, env }) {
  const b = await readJson(request);
  if (!b.exam) return fail(400, "Choose an exam.");
  const where = ["b.exam = ?"], vals = [b.exam];
  if (b.class) { where.push("b.class = ?"); vals.push(b.class); }
  if (b.subject) { where.push("b.subject = ?"); vals.push(b.subject); }
  const chapters = (b.chapters || []).filter(Boolean).slice(0, 80);
  if (chapters.length) { where.push(`b.chapter IN (${chapters.map(() => "?").join(",")})`); vals.push(...chapters); }
  const counts = b.counts || {};
  const picked = [], short = [];
  for (let d = 1; d <= 5; d++) {
    const n = Math.max(0, Math.min(300, Number(counts[d]) || 0));
    if (!n) continue;
    const { results } = await env.DB.prepare(
      `SELECT b.id,
         EXISTS (SELECT 1 FROM questions q JOIN tests t ON t.id = q.test_id WHERE q.bank_id = b.id AND t.series_id = ?) AS in_series,
         (SELECT COUNT(*) FROM questions q WHERE q.bank_id = b.id) AS used
       FROM bank_questions b WHERE ${where.join(" AND ")} AND b.difficulty = ?
       ORDER BY in_series, used, RANDOM() LIMIT ?`
    ).bind(Number(b.seriesId) || 0, ...vals, d, n).all();
    picked.push(...results.map((r) => r.id));
    if (results.length < n) short.push({ difficulty: d, wanted: n, found: results.length });
  }
  return json({ ids: picked, short });
}
