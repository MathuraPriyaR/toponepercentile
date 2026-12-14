// POST /api/admin/bank/images (multipart): field "ids" = JSON list of bank ids to match against, field "files" = pictures.
// Each picture is stored for every listed question whose Image column has that file name.
import { json, fail } from "../../../../lib/http.js";
import { loadBank } from "../../../../lib/bank-db.js";

const TYPES = { "image/png": 1, "image/jpeg": 1, "image/webp": 1, "image/gif": 1, "image/svg+xml": 1 };

export async function onRequestPost({ request, env }) {
  if (!env.QIMG) return fail(503, "Image storage isn't set up yet. Ask your developer to switch on R2 in Cloudflare.");
  const form = await request.formData();
  let ids = [];
  try { ids = JSON.parse(form.get("ids") || "[]").map(Number).filter(Number.isInteger).slice(0, 1000); } catch { return fail(400, "Bad question list."); }
  const qs = await loadBank(env.DB, ids);
  const saved = [], unmatched = [];
  for (const f of form.getAll("files")) {
    if (typeof f === "string") continue;
    if (!TYPES[f.type]) return fail(400, `${f.name}: only PNG, JPG, WEBP, GIF or SVG images.`);
    if (f.size > 2 * 1024 * 1024) return fail(400, `${f.name}: images must be under 2 MB.`);
    const targets = qs.filter((q) => q.image === f.name);
    if (!targets.length) { unmatched.push(f.name); continue; }
    const bytes = await f.arrayBuffer();
    for (const q of targets) await env.QIMG.put(`bank/${q.id}/${f.name}`, bytes, { httpMetadata: { contentType: f.type } });
    saved.push(f.name);
  }
  const missing = [...new Set(qs.filter((q) => q.image && !saved.includes(q.image)).map((q) => q.image))];
  return json({ ok: true, saved, unmatched, missing });
}
