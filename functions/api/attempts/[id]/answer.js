// Autosave one answer: { questionId, v, r }  (v = value, r = marked for review). Rejected after the deadline.
import { json, fail, readJson, now } from "../../../../lib/http.js";
import { requireUser } from "../../../../lib/auth.js";

export async function onRequestPut({ request, env, data, params }) {
  const u = requireUser(data);
  const b = await readJson(request, 8 * 1024);
  const attempt = await env.DB.prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?").bind(Number(params.id), u.id).first();
  if (!attempt) return fail(404, "Attempt not found.");
  if (attempt.submitted_at) return fail(409, "This test has already been submitted.");
  if (now() > attempt.deadline + 5) return fail(409, "Time is up. Your saved answers have been submitted.");
  const q = await env.DB.prepare("SELECT id, type, options FROM questions WHERE id = ? AND test_id = ?").bind(Number(b.questionId), attempt.test_id).first();
  if (!q) return fail(400, "Unknown question.");

  let v = b.v;
  const n = q.options ? JSON.parse(q.options).length : 0;
  const okIndex = (x) => Number.isInteger(x) && x >= 0 && x < n;
  if (v === null || v === undefined || v === "") v = null;
  else if (q.type === "single" && !okIndex(v)) return fail(400, "Invalid answer.");
  else if (q.type === "multi" && !(Array.isArray(v) && v.length <= n && v.every(okIndex))) return fail(400, "Invalid answer.");
  else if (q.type === "numerical" && !(typeof v === "string" && v.length <= 20 && /^-?\d*\.?\d*$/.test(v))) return fail(400, "Enter a number.");

  const answers = JSON.parse(attempt.answers || "{}");
  if (v === null && !b.r) delete answers[q.id]; else answers[q.id] = { v, r: !!b.r };
  await env.DB.prepare("UPDATE attempts SET answers = ? WHERE id = ? AND submitted_at IS NULL").bind(JSON.stringify(answers), attempt.id).run();
  return json({ ok: true, serverNow: now() });
}
