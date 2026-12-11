// The logged-in student's unlocked test series, their tests and their attempts.
import { json, now } from "../../lib/http.js";
import { requireUser } from "../../lib/auth.js";

export async function onRequestGet({ env, data }) {
  const u = requireUser(data);
  if (u.role !== "admin" && u.status !== "approved") return json({ series: [], pending: true });
  const admin = u.role === "admin";
  const { results: series } = await env.DB.prepare(
    admin ? "SELECT * FROM series ORDER BY id"
          : "SELECT s.* FROM series s JOIN grants g ON g.series_id = s.id WHERE g.user_id = ? AND s.published = 1 ORDER BY s.id"
  ).bind(...(admin ? [] : [u.id])).all();
  if (!series.length) return json({ series: [] });
  const ids = series.map((s) => s.id);
  const { results: tests } = await env.DB.prepare(
    `SELECT t.id, t.series_id, t.title, t.kind, t.sections, t.duration_min, t.opens_at, t.closes_at, t.published,
            (SELECT COUNT(*) FROM questions q WHERE q.test_id = t.id) AS question_count,
            a.id AS attempt_id, a.submitted_at, a.deadline, a.score, a.max_score
     FROM tests t LEFT JOIN attempts a ON a.test_id = t.id AND a.user_id = ?
     WHERE t.series_id IN (${ids.map(() => "?").join(",")}) ${admin ? "" : "AND t.published = 1"}
     ORDER BY t.series_id, COALESCE(t.opens_at, 0), t.id`
  ).bind(u.id, ...ids).all();
  const t = now();
  const status = (x) => {
    if (x.attempt_id && (x.submitted_at || t > x.deadline)) return "done";
    if (x.attempt_id) return "in_progress";
    if (x.opens_at && t < x.opens_at) return "upcoming";
    if (x.closes_at && t > x.closes_at) return "closed";
    return "open";
  };
  return json({
    serverNow: t,
    series: series.map((s) => ({
      id: s.id, title: s.title, exam: s.exam, description: s.description,
      tests: tests.filter((x) => x.series_id === s.id).map((x) => ({
        id: x.id, title: x.title, kind: x.kind, subjects: [...new Set(JSON.parse(x.sections).map((z) => z.subject).filter(Boolean))], durationMin: x.duration_min, questionCount: x.question_count,
        opensAt: x.opens_at, closesAt: x.closes_at, published: !!x.published, status: status(x),
        attemptId: x.attempt_id, score: x.score, maxScore: x.max_score,
      })),
    })),
  });
}
