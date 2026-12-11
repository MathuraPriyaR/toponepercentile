// Local development only: move an attempt's deadline into the past (used by the tests).
import { json, fail, readJson } from "../../../lib/http.js";
export async function onRequestPost({ env, request }) {
  if (env.ENV !== "local") return fail(404, "Not found.");
  const { attemptId } = await readJson(request);
  await env.DB.prepare("UPDATE attempts SET deadline = strftime('%s','now') - 60 WHERE id = ?").bind(Number(attemptId)).run();
  return json({ ok: true });
}
