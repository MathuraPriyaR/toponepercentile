// GET ?status=open|all: student reports on questions, newest test first, with the question and its key.
// POST { questionId, status: 'no_change' | 'fixed', reply }: answer every open report on one question.
// (Correcting the key through PATCH /api/admin/questions/<id> also closes them as "fixed".)
import { json, fail, readJson, now, str } from "../../../lib/http.js";
import { parseAnswer } from "../../../lib/scoring.js";
import { describeKey } from "../../../lib/key-change.js";

export async function onRequestGet({ env, request }) {
  const all = new URL(request.url).searchParams.get("status") === "all";
  const { results } = await env.DB.prepare(
    `SELECT r.id, r.question_id, r.test_id, r.kind, r.message, r.status, r.reply, r.created_at, r.resolved_at,
            u.name, q.number, q.type, q.body, q.answer, q.bonus, t.title AS test_title
     FROM question_reports r JOIN users u ON u.id = r.user_id JOIN questions q ON q.id = r.question_id JOIN tests t ON t.id = r.test_id
     ${all ? "" : "WHERE r.status = 'open'"} ORDER BY r.created_at DESC LIMIT 500`
  ).all();
  return json({
    reports: results.map((r) => {
      const { answer, body, ...rest } = r;
      return { ...rest, body: body.length > 200 ? body.slice(0, 199) + "…" : body, keyText: describeKey(r.type, parseAnswer({ answer })) };
    }),
  });
}

export async function onRequestPost({ env, request, data }) {
  const b = await readJson(request);
  if (!["no_change", "fixed"].includes(b.status)) return fail(400, "Choose how the report was settled.");
  const reply = str(b.reply, 300);
  if (reply.length < 5) return fail(400, "Write a short reply. The students who reported it will see it.");
  const r = await env.DB.prepare(
    "UPDATE question_reports SET status = ?, reply = ?, resolved_by = ?, resolved_at = ? WHERE question_id = ? AND status = 'open' RETURNING id"
  ).bind(b.status, reply, data.user.id, now(), Number(b.questionId)).all();
  return json({ ok: true, answered: r.results.length });
}
