// PATCH { published?, answersReleased? }   DELETE: remove a test (only if nobody has taken it).
import { json, fail, readJson } from "../../../../../lib/http.js";

export async function onRequestPatch({ request, env, params }) {
  const b = await readJson(request);
  const id = Number(params.id);
  const test = await env.DB.prepare("SELECT id FROM tests WHERE id = ?").bind(id).first();
  if (!test) return fail(404, "Test not found.");
  if (typeof b.published === "boolean") await env.DB.prepare("UPDATE tests SET published = ? WHERE id = ?").bind(b.published ? 1 : 0, id).run();
  if (typeof b.answersReleased === "boolean") await env.DB.prepare("UPDATE tests SET answers_released = ? WHERE id = ?").bind(b.answersReleased ? 1 : 0, id).run();
  return json({ ok: true });
}

export async function onRequestDelete({ env, params }) {
  const id = Number(params.id);
  const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE test_id = ?").bind(id).first();
  if (used.n) return fail(409, "Students have taken this test. Unpublish it instead of deleting it.");
  await env.DB.prepare("DELETE FROM tests WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
