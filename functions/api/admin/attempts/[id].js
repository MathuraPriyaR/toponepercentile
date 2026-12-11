// DELETE: reset an attempt so the student can take the test again.
import { json } from "../../../../lib/http.js";
export async function onRequestDelete({ env, params }) {
  await env.DB.prepare("DELETE FROM attempts WHERE id = ?").bind(Number(params.id)).run();
  return json({ ok: true });
}
