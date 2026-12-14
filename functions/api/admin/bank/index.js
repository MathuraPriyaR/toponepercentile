// GET /api/admin/bank?exam=&class=&subject=&chapter=&difficulty=&q=&unusedIn=<seriesId>&offset=
// Lists bank questions (newest first, 50 at a time) with how often each has been used, plus filter choices.
import { json } from "../../../../lib/http.js";

export async function onRequestGet({ env, request }) {
  const p = new URL(request.url).searchParams;
  const where = [], vals = [];
  for (const k of ["exam", "class", "subject", "chapter"]) if (p.get(k)) { where.push(`b.${k} = ?`); vals.push(p.get(k)); }
  if (p.get("difficulty")) { where.push("b.difficulty = ?"); vals.push(Number(p.get("difficulty"))); }
  if (p.get("q")) { where.push("(b.body LIKE ? OR b.topic LIKE ? OR b.ext_id LIKE ? OR b.source LIKE ?)"); const like = `%${p.get("q")}%`; vals.push(like, like, like, like); }
  if (p.get("unusedIn")) { where.push("NOT EXISTS (SELECT 1 FROM questions q JOIN tests t ON t.id = q.test_id WHERE q.bank_id = b.id AND t.series_id = ?)"); vals.push(Number(p.get("unusedIn"))); }
  const ids = (p.get("ids") || "").split(",").filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 90);
  if (ids.length) { where.push(`b.id IN (${ids.map(() => "?").join(",")})`); vals.push(...ids); }
  const limit = ids.length ? 300 : 50;
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const offset = Math.max(0, Number(p.get("offset")) || 0);
  const { results } = await env.DB.prepare(
    `SELECT b.*, (SELECT COUNT(*) FROM questions q WHERE q.bank_id = b.id) AS used,
            (SELECT GROUP_CONCAT(t.title, ' · ') FROM questions q JOIN tests t ON t.id = q.test_id WHERE q.bank_id = b.id) AS used_in
     FROM bank_questions b ${w} ORDER BY b.id DESC LIMIT ? OFFSET ?`
  ).bind(...vals, limit, offset).all();
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM bank_questions b ${w}`).bind(...vals).first();
  const { results: byDiff } = await env.DB.prepare(`SELECT difficulty, COUNT(*) AS n FROM bank_questions b ${w} GROUP BY difficulty`).bind(...vals).all();
  const { results: facets } = await env.DB.prepare("SELECT exam, class, subject, chapter, COUNT(*) AS n FROM bank_questions GROUP BY exam, class, subject, chapter ORDER BY subject, chapter").all();
  return json({
    questions: results.map((r) => ({ ...r, options: r.options ? JSON.parse(r.options) : null, answer: JSON.parse(r.answer) })),
    total: total.n, offset, byDifficulty: Object.fromEntries(byDiff.map((r) => [r.difficulty, r.n])), facets,
  });
}
