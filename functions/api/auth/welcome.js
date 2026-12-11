// POST: the student has seen the one-time welcome on Home.
import { json, now } from "../../../lib/http.js";
import { requireUser } from "../../../lib/auth.js";

export async function onRequestPost({ env, data }) {
  const u = requireUser(data);
  if (!u.welcomed_at) await env.DB.prepare("UPDATE users SET welcomed_at = ? WHERE id = ?").bind(now(), u.id).run();
  return json({ ok: true });
}
