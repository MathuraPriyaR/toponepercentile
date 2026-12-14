// GET: every series with its tests.  POST { slug, title, exam, description }: create a series.
import { json, fail, readJson, now } from "../../../lib/http.js";
import { validateSeries } from "../../../lib/test-import.js";
import { missingChecks, CHECKS } from "../../../lib/checklist.js";

export async function onRequestGet({ env }) {
  const { results: series } = await env.DB.prepare("SELECT * FROM series ORDER BY id").all();
  const { results: tests } = await env.DB.prepare(
    `SELECT t.id, t.series_id, t.slug, t.title, t.kind, t.duration_min, t.opens_at, t.closes_at, t.published, t.answers_released, t.checklist,
            (SELECT COUNT(*) FROM question_reports r WHERE r.test_id = t.id AND r.status = 'open') AS open_reports,
            (SELECT COUNT(*) FROM questions q WHERE q.test_id = t.id) AS question_count,
            (SELECT COUNT(*) FROM attempts a WHERE a.test_id = t.id) AS attempt_count
     FROM tests t ORDER BY t.series_id, t.id`
  ).all();
  tests.forEach((t) => { t.checklist = JSON.parse(t.checklist || "{}"); t.missing = missingChecks(t.checklist).length; });
  return json({ checks: CHECKS, series: series.map((s) => ({ ...s, tests: tests.filter((t) => t.series_id === s.id) })) });
}

export async function onRequestPost({ request, env }) {
  let s;
  try { s = validateSeries(await readJson(request)); } catch (e) { return fail(400, e.message); }
  const exists = await env.DB.prepare("SELECT id FROM series WHERE slug = ?").bind(s.slug).first();
  if (exists) return fail(409, "A series with this slug already exists.");
  const row = await env.DB.prepare("INSERT INTO series (slug, title, exam, description, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *")
    .bind(s.slug, s.title, s.exam, s.description, now()).first();
  return json({ series: row }, 201);
}
