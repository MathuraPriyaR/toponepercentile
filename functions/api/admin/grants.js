// POST { userId, seriesId } unlocks a series for a student; DELETE with the same body locks it again.
import { json, fail, readJson, now } from "../../../lib/http.js";

async function body(request) {
  const b = await readJson(request);
  const userId = Number(b.userId), seriesId = Number(b.seriesId);
  if (!userId || !seriesId) throw Object.assign(new Error(), { bad: true });
  return { userId, seriesId };
}

export async function onRequestPost({ request, env, data }) {
  let b; try { b = await body(request); } catch { return fail(400, "userId and seriesId are required."); }
  const u = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(b.userId).first();
  const s = await env.DB.prepare("SELECT id FROM series WHERE id = ?").bind(b.seriesId).first();
  if (!u || !s) return fail(404, "Student or series not found.");
  await env.DB.prepare("INSERT OR IGNORE INTO grants (user_id, series_id, granted_by, granted_at) VALUES (?, ?, ?, ?)")
    .bind(b.userId, b.seriesId, data.user.id, now()).run();
  return json({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  let b; try { b = await body(request); } catch { return fail(400, "userId and seriesId are required."); }
  await env.DB.prepare("DELETE FROM grants WHERE user_id = ? AND series_id = ?").bind(b.userId, b.seriesId).run();
  return json({ ok: true });
}
