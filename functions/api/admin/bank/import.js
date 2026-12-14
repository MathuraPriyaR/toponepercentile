// POST /api/admin/bank/import { rows, testCells?, seriesId?, dryRun? }
// rows: the Questions sheet as objects keyed by heading (read in the browser by lib/xlsx-read.js).
// testCells: the optional Test sheet; with it (and a series) the questions also become a new, unpublished test.
// Every problem comes back at once, row by row; nothing is saved unless the whole sheet is clean.
import { json, fail, readJson } from "../../../../lib/http.js";
import { validateRows, validateTestSheet } from "../../../../lib/bank-import.js";
import { matchExisting, saveQuestions, buildTest } from "../../../../lib/bank-db.js";

export async function onRequestPost({ request, env, data }) {
  const b = await readJson(request, 8 * 1024 * 1024);
  const { questions, errors } = validateRows(Array.isArray(b.rows) ? b.rows : []);
  let test = null;
  if (b.testCells) {
    const t = validateTestSheet(b.testCells);
    errors.push(...t.errors);
    test = t.test;
    if (!b.seriesId) errors.push({ row: null, sheet: "Test", column: null, message: "Choose which test series the new test goes into." });
  }
  if (errors.length) return json({ ok: false, errors, count: questions.length }, 400);
  const existing = await matchExisting(env.DB, questions);
  const summary = { total: questions.length, updates: existing.filter(Boolean).length, images: questions.filter((q) => q.image).length };
  summary.added = summary.total - summary.updates;
  if (b.dryRun) return json({ ok: true, dryRun: true, summary, test });
  const saved = await saveQuestions(env.DB, questions, data.user?.id);
  let built = null;
  if (test) {
    try { built = await buildTest(env.DB, b.seriesId, test, saved.ids); }
    catch (e) { return fail(e.status || 400, `The questions were saved to the bank, but the test wasn't created: ${e.message}`, { saved: saved.ids.length }); }
  }
  return json({ ok: true, summary, ids: saved.ids, images: questions.map((q, i) => (q.image ? { id: saved.ids[i], image: q.image } : null)).filter(Boolean), test: built }, 201);
}
