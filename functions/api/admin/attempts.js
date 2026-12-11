// Every attempt with student and test names (optionally ?testId=).
import { json } from "../../../lib/http.js";

export async function onRequestGet({ env, request }) {
  const testId = new URL(request.url).searchParams.get("testId");
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.test_id, a.started_at, a.submitted_at, a.deadline, a.score, a.max_score,
            u.name, u.email, u.class, t.title AS test_title
     FROM attempts a JOIN users u ON u.id = a.user_id JOIN tests t ON t.id = a.test_id
     ${testId ? "WHERE a.test_id = ?" : ""} ORDER BY a.started_at DESC LIMIT 500`
  ).bind(...(testId ? [Number(testId)] : [])).all();
  return json({ attempts: results });
}
