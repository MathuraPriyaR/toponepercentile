// Access checks and attempt handling shared by the student endpoints.
import { HttpError, now } from "./http.js";
import { scoreAttempt } from "./scoring.js";

// Returns the test if this user may take it; throws otherwise. Admins can open any test (preview).
export async function accessibleTest(env, user, testId) {
  const test = await env.DB.prepare(
    "SELECT t.*, s.exam, s.title AS series_title, s.published AS series_published FROM tests t JOIN series s ON s.id = t.series_id WHERE t.id = ?"
  ).bind(Number(testId)).first();
  if (!test) throw new HttpError(404, "Test not found.");
  if (user.role === "admin") return test;
  if (user.status !== "approved") throw new HttpError(403, "Your account is waiting for approval.");
  if (!test.published || !test.series_published) throw new HttpError(404, "Test not found.");
  const grant = await env.DB.prepare("SELECT 1 FROM grants WHERE user_id = ? AND series_id = ?").bind(user.id, test.series_id).first();
  if (!grant) throw new HttpError(403, "This test series is not unlocked for your account yet.");
  return test;
}

export async function loadQuestions(env, testId) {
  const { results } = await env.DB.prepare("SELECT * FROM questions WHERE test_id = ? ORDER BY number").bind(testId).all();
  return results;
}

export function publicQuestion(q, testId) {
  return {
    id: q.id, section: q.section, number: q.number, type: q.type, body: q.body,
    options: q.options ? JSON.parse(q.options) : null, subject: q.subject,
    marks: [q.marks_correct, q.marks_wrong], partial: q.partial,
    image: q.image ? (q.image.includes("/") ? `/api/img/${q.image}` : `/api/img/tests/${testId}/${q.image}`) : null,
  };
}

// Score and close an attempt (idempotent).
export async function finalize(env, attempt, test) {
  if (attempt.submitted_at) return attempt;
  const questions = await loadQuestions(env, test.id);
  const result = scoreAttempt(questions, JSON.parse(attempt.answers || "{}"), JSON.parse(test.sections));
  const submittedAt = Math.min(now(), attempt.deadline);
  return env.DB.prepare(
    "UPDATE attempts SET submitted_at = ?, score = ?, max_score = ?, breakdown = ?, key_version = ? WHERE id = ? AND submitted_at IS NULL RETURNING *"
  ).bind(submittedAt, result.score, result.max, JSON.stringify(result), test.key_version || 0, attempt.id).first()
    || env.DB.prepare("SELECT * FROM attempts WHERE id = ?").bind(attempt.id).first();
}

// Statement that re-marks a submitted attempt against the test's current key (after a key correction).
export function rescoreStatement(env, attempt, test, questions) {
  const result = scoreAttempt(questions, JSON.parse(attempt.answers || "{}"), JSON.parse(test.sections));
  return env.DB.prepare("UPDATE attempts SET score = ?, max_score = ?, breakdown = ?, key_version = ? WHERE id = ? RETURNING *")
    .bind(result.score, result.max, JSON.stringify(result), test.key_version || 0, attempt.id);
}

// Re-mark one attempt now if it was scored against an older key; returns the up-to-date row.
export async function freshAttempt(env, attempt, test) {
  if (!attempt.submitted_at || (attempt.key_version || 0) >= (test.key_version || 0)) return attempt;
  return (await rescoreStatement(env, attempt, test, await loadQuestions(env, test.id)).first()) || attempt;
}

// Load an attempt the user may see; auto-submits it if time is up.
export async function ownAttempt(env, user, attemptId) {
  let attempt = await env.DB.prepare("SELECT * FROM attempts WHERE id = ?").bind(Number(attemptId)).first();
  if (!attempt || (attempt.user_id !== user.id && user.role !== "admin")) throw new HttpError(404, "Attempt not found.");
  const test = await env.DB.prepare("SELECT t.*, s.exam, s.title AS series_title FROM tests t JOIN series s ON s.id = t.series_id WHERE t.id = ?").bind(attempt.test_id).first();
  if (!attempt.submitted_at && now() > attempt.deadline + 5) attempt = await finalize(env, attempt, test);
  attempt = await freshAttempt(env, attempt, test);
  return { attempt, test };
}
