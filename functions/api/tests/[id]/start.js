// Start (or resume) a test. Returns the questions WITHOUT answers or solutions.
import { json, fail, now } from "../../../../lib/http.js";
import { requireUser } from "../../../../lib/auth.js";
import { accessibleTest, loadQuestions, publicQuestion } from "../../../../lib/tests.js";

export async function onRequestPost({ env, data, params }) {
  const u = requireUser(data);
  const test = await accessibleTest(env, u, params.id);
  let attempt = await env.DB.prepare("SELECT * FROM attempts WHERE user_id = ? AND test_id = ?").bind(u.id, test.id).first();
  const t = now();
  if (attempt && (attempt.submitted_at || t > attempt.deadline + 5)) return json({ done: true, attemptId: attempt.id });
  if (!attempt) {
    if (u.role !== "admin") {
      if (test.opens_at && t < test.opens_at) return fail(403, "This test has not opened yet.");
      if (test.closes_at && t > test.closes_at) return fail(403, "This test has closed.");
    }
    const deadline = t + test.duration_min * 60;
    attempt = await env.DB.prepare(
      "INSERT INTO attempts (user_id, test_id, started_at, deadline) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, test_id) DO NOTHING RETURNING *"
    ).bind(u.id, test.id, t, deadline).first()
      || await env.DB.prepare("SELECT * FROM attempts WHERE user_id = ? AND test_id = ?").bind(u.id, test.id).first();
  }
  const questions = await loadQuestions(env, test.id);
  return json({
    serverNow: t,
    test: { id: test.id, title: test.title, series: test.series_title, exam: test.exam, durationMin: test.duration_min, kind: test.kind,
            instructions: test.instructions, sections: JSON.parse(test.sections) },
    attempt: { id: attempt.id, deadline: attempt.deadline, answers: JSON.parse(attempt.answers || "{}"), times: JSON.parse(attempt.times || "{}") },
    questions: questions.map((q) => publicQuestion(q, test.id)),
  });
}
