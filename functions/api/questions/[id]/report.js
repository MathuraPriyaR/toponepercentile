// POST { kind, message }: a student reports a problem with a question, from the exam or the result page.
// Only someone who has started this test can report on it. One report per student per question;
// sending again updates it while it is still waiting for staff.
import { json, fail, readJson, now, str } from "../../../../lib/http.js";
import { requireUser } from "../../../../lib/auth.js";
import { allow } from "../../../../lib/ratelimit.js";

const KINDS = ["key", "question", "options", "image", "other"];

export async function onRequestPost({ request, env, data, params }) {
  const u = requireUser(data);
  const b = await readJson(request, 4 * 1024);
  if (!KINDS.includes(b.kind)) return fail(400, "Choose what the problem is.");
  const message = str(b.message, 500);
  if (b.kind === "other" && message.length < 5) return fail(400, "Tell us briefly what is wrong.");
  const q = await env.DB.prepare("SELECT id, test_id FROM questions WHERE id = ?").bind(Number(params.id)).first();
  if (!q) return fail(404, "Question not found.");
  const attempt = await env.DB.prepare("SELECT id FROM attempts WHERE user_id = ? AND test_id = ?").bind(u.id, q.test_id).first();
  if (!attempt) return fail(403, "You can report a question only in a test you have taken.");
  if (!(await allow(env, `report:${u.id}`, 30, 3600))) return fail(429, "Too many reports in an hour. Please try again later.");
  const old = await env.DB.prepare("SELECT status FROM question_reports WHERE user_id = ? AND question_id = ?").bind(u.id, q.id).first();
  if (old && old.status !== "open") return fail(409, "TOP has already answered your report on this question.");
  await env.DB.prepare(
    `INSERT INTO question_reports (question_id, test_id, user_id, kind, message, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, question_id) DO UPDATE SET kind = excluded.kind, message = excluded.message`
  ).bind(q.id, q.test_id, u.id, b.kind, message, now()).run();
  return json({ ok: true }, 201);
}
