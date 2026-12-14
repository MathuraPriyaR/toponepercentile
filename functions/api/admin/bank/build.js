// POST /api/admin/bank/build { seriesId, title, kind, duration_min, opens_at?, closes_at?, instructions?, ids: [bank ids in order] }
// Creates an unpublished test from bank questions.
import { json, fail, readJson } from "../../../../lib/http.js";
import { buildTest } from "../../../../lib/bank-db.js";

export async function onRequestPost({ request, env }) {
  const b = await readJson(request, 256 * 1024);
  const title = String(b.title || "").trim().slice(0, 120);
  const duration = Number(b.duration_min);
  if (!title) return fail(400, "Give the test a title.");
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) return fail(400, "Duration must be 1 to 600 minutes.");
  const kind = b.kind === "chapter" ? "chapter" : "full";
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "test";
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Number.isInteger);
  const r = await buildTest(env.DB, b.seriesId, { title, slug, kind, duration_min: duration, instructions: String(b.instructions || ""),
    opens_at: Number(b.opens_at) || null, closes_at: Number(b.closes_at) || null }, ids);
  return json({ ok: true, ...r }, 201);
}
