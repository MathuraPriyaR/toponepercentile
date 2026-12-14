// The logged-in student's results across every submitted test, for the Analysis and Home pages.
// Per test: score, subject / topic / question-type breakdowns, negative marks and how the time was spent.
// Batch average is shown only when at least 3 students have taken a test, so no one's score can be worked out.
import { json, now } from "../../lib/http.js";
import { requireUser } from "../../lib/auth.js";
import { finalize, freshAttempt } from "../../lib/tests.js";

const MIN_FOR_AVERAGE = 3;

export async function onRequestGet({ env, data }) {
  const u = requireUser(data);
  const { results: rows } = await env.DB.prepare(
    `SELECT a.*, t.title, t.kind, t.sections, t.duration_min, t.key_version AS test_key_version, s.id AS series_id, s.title AS series_title, s.exam
     FROM attempts a JOIN tests t ON t.id = a.test_id JOIN series s ON s.id = t.series_id
     WHERE a.user_id = ? ORDER BY a.started_at`
  ).bind(u.id).all();

  // Score any attempt whose time ran out without a submit, and re-mark any scored before a key correction.
  const attempts = [];
  for (const r of rows) {
    const test = { id: r.test_id, sections: r.sections, key_version: r.test_key_version };
    if (r.submitted_at) attempts.push({ ...r, ...(await freshAttempt(env, r, test)) });
    else if (now() > r.deadline + 5) attempts.push({ ...r, ...(await finalize(env, r, test)) });
  }
  if (!attempts.length) return json({ attempts: [] });

  const ids = [...new Set(attempts.map((a) => a.test_id))];
  const marks = ids.map(() => "?").join(",");
  const { results: avgs } = await env.DB.prepare(
    `SELECT a.test_id, AVG(a.score * 100.0 / a.max_score) AS pct, COUNT(*) AS n
     FROM attempts a JOIN users u ON u.id = a.user_id
     WHERE a.submitted_at IS NOT NULL AND a.max_score > 0 AND u.role = 'student' AND a.test_id IN (${marks})
     GROUP BY a.test_id`
  ).bind(...ids).all();
  const { results: qs } = await env.DB.prepare(
    `SELECT id, test_id, subject, topic, type, marks_correct, difficulty FROM questions WHERE test_id IN (${marks})`
  ).bind(...ids).all();

  const blank = () => ({ correct: 0, wrong: 0, partial: 0, skipped: 0, total: 0, secs: 0 });
  return json({
    attempts: attempts.map((a) => {
      const b = JSON.parse(a.breakdown || "{}");
      const per = b.perQuestion || {};
      const times = JSON.parse(a.times || "{}");
      const timeBySubject = {}, timeByTopic = {}, byType = {}, byDifficulty = {}, negBySubject = {};
      const timeByStatus = { correct: 0, wrong: 0, skipped: 0 };
      let negative = 0, used = 0;
      const mine = qs.filter((q) => q.test_id === a.test_id);
      const spent = mine.map((q) => times[q.id] || 0).filter(Boolean).sort((x, y) => x - y);
      const median = spent.length ? spent[Math.floor(spent.length / 2)] : 0;
      let slowWrong = 0;
      for (const q of mine) {
        const r = per[q.id] || { status: "skipped", marks: 0 };
        const secs = times[q.id] || 0;
        const status = r.status === "partial" ? "wrong" : r.status;
        used += secs;
        if (r.marks < 0) negative += r.marks;
        const subj = q.subject || "General", topic = `${subj} · ${q.topic || "General"}`;
        if (r.marks < 0) negBySubject[subj] = (negBySubject[subj] || 0) + r.marks;
        timeBySubject[subj] = (timeBySubject[subj] || 0) + secs;
        timeByTopic[topic] = (timeByTopic[topic] || 0) + secs;
        timeByStatus[status] += secs;
        const t = byType[q.type] || (byType[q.type] = blank());
        t[r.status] += 1; t.total += 1; t.secs += secs;
        if (q.difficulty) {
          const d = byDifficulty[q.difficulty] || (byDifficulty[q.difficulty] = { ...blank(), lost: 0 });
          d[r.status] += 1; d.total += 1; d.secs += secs; d.lost += q.marks_correct - r.marks;
        }
        if (status === "wrong" && median && secs > 2 * median) slowWrong += 1;
      }
      const avg = avgs.find((x) => x.test_id === a.test_id);
      return {
        id: a.id, testId: a.test_id, title: a.title, series: a.series_title, seriesId: a.series_id, exam: a.exam, kind: a.kind,
        durationMin: a.duration_min, startedAt: a.started_at, submittedAt: a.submitted_at, score: a.score, max: a.max_score,
        correct: b.correct || 0, wrong: b.wrong || 0, partial: b.partial || 0, skipped: b.skipped || 0,
        bySubject: b.bySubject || {}, byTopic: b.byTopic || {}, byType, byDifficulty,
        timeBySubject, timeByTopic, timeByStatus, timeUsed: used, negBySubject,
        negative: Math.round(negative * 100) / 100, slowWrong,
        batchAvg: avg && avg.n >= MIN_FOR_AVERAGE ? Math.round(avg.pct) : null,
      };
    }),
  });
}
