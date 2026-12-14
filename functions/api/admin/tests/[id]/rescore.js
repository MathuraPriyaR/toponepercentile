// POST: re-mark the next batch of attempts still scored against an older key. Returns { rescored, left }.
import { json, fail } from "../../../../../lib/http.js";
import { rescoreBatch } from "../../../../../lib/rescore.js";

export async function onRequestPost({ env, params }) {
  const test = await env.DB.prepare("SELECT id FROM tests WHERE id = ?").bind(Number(params.id)).first();
  if (!test) return fail(404, "Test not found.");
  return json(await rescoreBatch(env, test.id));
}
