// The logged-in student's results across every submitted test, for the Analysis and Home pages.
// Batch average is shown only when at least 3 students have taken a test, so no one's score can be worked out.
import { json, now } from "../../lib/http.js";
import { requireUser } from "../../lib/auth.js";
import { finalize } from "../../lib/tests.js";

const MIN_FOR_AVERAGE = 3;

export async function onRequestGet({ env, data }) {
  const u = requireUser(data);
  const { results: rows } = await env.DB.prepare(
    `SELECT a.*, t.title, t.kind, t.sections, t.id AS tid, s.title AS series_title
     FROM attempts a JOIN tests t ON t.id = a.test_id JOIN series s ON s.id = t.series_id
     WHERE a.user_id = ? ORDER BY a.started_at`
  ).bind(u.id).all();

  // Score any attempt whose time ran out without a submit.
  const attempts = [];
  for (const r of rows) {
    if (r.submitted_at) attempts.push(r);
    else if (now() > r.deadline + 5) attempts.push({ ...r, ...(await finalize(env, r, { id: r.test_id, sections: r.sections })) });
  }
  if (!attempts.length) return json({ attempts: [] });

  const ids = attempts.map((a) => a.test_id);
  const marks = ids.map(() => "?").join(",");
  const { results: avgs } = await env.DB.prepare(
    `SELECT a.test_id, AVG(a.score * 100.0 / a.max_score) AS pct, COUNT(*) AS n
     FROM attempts a JOIN users u ON u.id = a.user_id
     WHERE a.submitted_at IS NOT NULL AND a.max_score > 0 AND u.role = 'student' AND a.test_id IN (${marks})
     GROUP BY a.test_id`
  ).bind(...ids).all();
  const { results: qs } = await env.DB.prepare(
    `SELECT id, test_id, subject FROM questions WHERE test_id IN (${marks})`
  ).bind(...ids).all();

  return json({
    attempts: attempts.map((a) => {
      const b = JSON.parse(a.breakdown || "{}");
      const times = JSON.parse(a.times || "{}");
      const time = {};
      for (const q of qs) {
        if (q.test_id !== a.test_id || !times[q.id]) continue;
        const k = q.subject || "General";
        time[k] = (time[k] || 0) + times[q.id];
      }
      const avg = avgs.find((x) => x.test_id === a.test_id);
      return {
        id: a.id, testId: a.test_id, title: a.title, series: a.series_title, kind: a.kind,
        submittedAt: a.submitted_at, score: a.score, max: a.max_score,
        correct: b.correct || 0, wrong: b.wrong || 0, partial: b.partial || 0, skipped: b.skipped || 0,
        bySubject: b.bySubject || {}, byTopic: b.byTopic || {}, timeBySubject: time,
        batchAvg: avg && avg.n >= MIN_FOR_AVERAGE ? Math.round(avg.pct) : null,
      };
    }),
  });
}
