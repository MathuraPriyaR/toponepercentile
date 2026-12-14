// Result of an attempt: score, breakdown, and (once released) every question with the answer and solution.
import { json, fail } from "../../../../lib/http.js";
import { requireUser } from "../../../../lib/auth.js";
import { ownAttempt, loadQuestions, publicQuestion } from "../../../../lib/tests.js";
import { parseAnswer } from "../../../../lib/scoring.js";
import { describeChange } from "../../../../lib/key-change.js";

export async function onRequestGet({ env, data, params }) {
  const u = requireUser(data);
  const { attempt, test } = await ownAttempt(env, u, params.id);
  if (!attempt.submitted_at) return fail(409, "This test is still in progress.", { inProgress: true, testId: test.id });
  const breakdown = JSON.parse(attempt.breakdown || "{}");
  const answers = JSON.parse(attempt.answers || "{}");
  const showAnswers = !!test.answers_released || u.role === "admin";
  const questions = showAnswers
    ? (await loadQuestions(env, test.id)).map((q) => ({
        ...publicQuestion(q, test.id), topic: q.topic, bonus: !!q.bonus,
        answer: parseAnswer(q), solution: q.solution,
        yours: answers[q.id]?.v ?? null, result: breakdown.perQuestion?.[q.id] || { status: "skipped", marks: 0 },
      }))
    : null;
  delete breakdown.perQuestion;
  // Answer-key corrections made after the test, and this student's reports with TOP's replies.
  const { results: changes } = await env.DB.prepare(
    "SELECT k.number, k.question_id, k.before, k.after, k.reason, k.changed_at, q.type FROM key_changes k JOIN questions q ON q.id = k.question_id WHERE k.test_id = ? ORDER BY k.changed_at"
  ).bind(test.id).all();
  const { results: reports } = await env.DB.prepare(
    "SELECT question_id, kind, status, reply, created_at, resolved_at FROM question_reports WHERE test_id = ? AND user_id = ?"
  ).bind(test.id, attempt.user_id).all();
  return json({
    keyChanges: changes.map((c) => ({
      number: c.number, questionId: c.question_id, at: c.changed_at, reason: showAnswers ? c.reason : "",
      text: describeChange(c.type, JSON.parse(c.before), JSON.parse(c.after), showAnswers),
    })),
    reports: reports.map((r) => ({ questionId: r.question_id, kind: r.kind, status: r.status, reply: r.status === "open" ? "" : r.reply, at: r.created_at, resolvedAt: r.resolved_at })),
    attempt: { id: attempt.id, startedAt: attempt.started_at, submittedAt: attempt.submitted_at, score: attempt.score, maxScore: attempt.max_score,
               times: JSON.parse(attempt.times || "{}") },
    test: { id: test.id, title: test.title, series: test.series_title, exam: test.exam, sections: JSON.parse(test.sections) },
    breakdown, answersReleased: showAnswers, questions,
  });
}
