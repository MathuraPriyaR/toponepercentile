// POST { seriesId, test: <test JSON>, replace?: true }: import a test (unpublished until you publish it).
import { json, fail, readJson } from "../../../lib/http.js";
import { validateTest } from "../../../lib/test-import.js";
import { importTest } from "../../../lib/import-db.js";

export async function onRequestPost({ request, env }) {
  const b = await readJson(request, 4 * 1024 * 1024);
  const series = await env.DB.prepare("SELECT * FROM series WHERE id = ?").bind(Number(b.seriesId)).first();
  if (!series) return fail(404, "Choose a series first.");
  let t;
  try { t = validateTest(b.test, series.exam); } catch (e) { return fail(400, e.message); }
  const existing = await env.DB.prepare("SELECT id FROM tests WHERE series_id = ? AND slug = ?").bind(series.id, t.slug).first();
  if (existing) {
    if (!b.replace) return fail(409, `A test called "${t.slug}" is already in this series. Tick "replace" to overwrite it.`);
    const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE test_id = ?").bind(existing.id).first();
    if (used.n) return fail(409, "Students have already taken this test, so it cannot be replaced. Import it under a new slug.");
  }
  const testId = await importTest(env.DB, series.id, t, existing?.id);
  return json({ ok: true, testId, questions: t.questions.length }, 201);
}
