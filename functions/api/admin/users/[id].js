// PATCH { status: 'approved' | 'pending' | 'blocked' }   DELETE: remove the account and its data.
import { json, fail, readJson } from "../../../../lib/http.js";

export async function onRequestPatch({ request, env, data, params }) {
  const { status } = await readJson(request);
  if (!["approved", "pending", "blocked"].includes(status)) return fail(400, "Invalid status.");
  if (Number(params.id) === data.user.id) return fail(400, "You cannot change your own account here.");
  const row = await env.DB.prepare("UPDATE users SET status = ? WHERE id = ? AND role != 'admin' RETURNING id, status").bind(status, Number(params.id)).first();
  if (!row) return fail(404, "Student not found.");
  if (status === "blocked") await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.id).run();
  return json({ ok: true, user: row });
}

export async function onRequestDelete({ env, data, params }) {
  if (Number(params.id) === data.user.id) return fail(400, "You cannot delete your own account here.");
  const id = Number(params.id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    env.DB.prepare("DELETE FROM email_tokens WHERE user_id = ?").bind(id),
    env.DB.prepare("DELETE FROM grants WHERE user_id = ?").bind(id),
    env.DB.prepare("DELETE FROM attempts WHERE user_id = ?").bind(id),
    env.DB.prepare("DELETE FROM users WHERE id = ? AND role != 'admin'").bind(id),
  ]);
  return json({ ok: true });
}
