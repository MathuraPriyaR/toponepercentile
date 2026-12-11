import { json, fail } from "../../../../lib/http.js";
import { requireUser } from "../../../../lib/auth.js";
import { finalize } from "../../../../lib/tests.js";

export async function onRequestPost({ env, data, params }) {
  const u = requireUser(data);
  const attempt = await env.DB.prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?").bind(Number(params.id), u.id).first();
  if (!attempt) return fail(404, "Attempt not found.");
  const test = await env.DB.prepare("SELECT * FROM tests WHERE id = ?").bind(attempt.test_id).first();
  const done = await finalize(env, attempt, test);
  return json({ ok: true, attemptId: done.id, score: done.score, maxScore: done.max_score });
}
