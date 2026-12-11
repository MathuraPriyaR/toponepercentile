// Result of an attempt: score, breakdown, and (once released) every question with the answer and solution.
import { json, fail } from "../../../../lib/http.js";
import { requireUser } from "../../../../lib/auth.js";
import { ownAttempt, loadQuestions, publicQuestion } from "../../../../lib/tests.js";
import { parseAnswer } from "../../../../lib/scoring.js";

export async function onRequestGet({ env, data, params }) {
  const u = requireUser(data);
  const { attempt, test } = await ownAttempt(env, u, params.id);
  if (!attempt.submitted_at) return fail(409, "This test is still in progress.", { inProgress: true, testId: test.id });
  const breakdown = JSON.parse(attempt.breakdown || "{}");
  const answers = JSON.parse(attempt.answers || "{}");
  const showAnswers = !!test.answers_released || u.role === "admin";
  const questions = showAnswers
    ? (await loadQuestions(env, test.id)).map((q) => ({
        ...publicQuestion(q, test.id), topic: q.topic,
        answer: parseAnswer(q), solution: q.solution,
        yours: answers[q.id]?.v ?? null, result: breakdown.perQuestion?.[q.id] || { status: "skipped", marks: 0 },
      }))
    : null;
  delete breakdown.perQuestion;
  return json({
    attempt: { id: attempt.id, startedAt: attempt.started_at, submittedAt: attempt.submitted_at, score: attempt.score, maxScore: attempt.max_score,
               times: JSON.parse(attempt.times || "{}") },
    test: { id: test.id, title: test.title, series: test.series_title, exam: test.exam, sections: JSON.parse(test.sections) },
    breakdown, answersReleased: showAnswers, questions,
  });
}
