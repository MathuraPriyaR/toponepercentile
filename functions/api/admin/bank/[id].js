// DELETE /api/admin/bank/<id>: remove a question from the bank. Tests already built from it keep their own copy.
import { json, fail } from "../../../../lib/http.js";

export async function onRequestDelete({ env, params }) {
  const r = await env.DB.prepare("DELETE FROM bank_questions WHERE id = ? RETURNING id").bind(Number(params.id)).first();
  if (!r) return fail(404, "Question not found.");
  return json({ ok: true });
}
