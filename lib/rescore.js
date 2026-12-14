// Re-mark submitted attempts that were scored against an older answer key, a batch at a time
// (each Worker request may only run a limited number of database queries).
import { loadQuestions, rescoreStatement } from "./tests.js";

export const RESCORE_BATCH = 40;

export async function rescoreBatch(env, testId) {
  const test = await env.DB.prepare("SELECT * FROM tests WHERE id = ?").bind(testId).first();
  const { results: stale } = await env.DB.prepare(
    "SELECT * FROM attempts WHERE test_id = ? AND submitted_at IS NOT NULL AND key_version < ? ORDER BY id LIMIT ?"
  ).bind(testId, test.key_version, RESCORE_BATCH).all();
  if (stale.length) {
    const questions = await loadQuestions(env, testId);
    await env.DB.batch(stale.map((a) => rescoreStatement(env, a, test, questions)));
  }
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE test_id = ? AND submitted_at IS NOT NULL AND key_version < ?")
    .bind(testId, test.key_version).first();
  return { rescored: stale.length, left: left.n };
}
