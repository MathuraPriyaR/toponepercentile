// Upload question images for a test (multipart form, field "files"). Stored privately in R2.
import { json, fail } from "../../../../../lib/http.js";

const TYPES = { "image/png": 1, "image/jpeg": 1, "image/webp": 1, "image/gif": 1, "image/svg+xml": 1 };

export async function onRequestPost({ request, env, params }) {
  if (!env.QIMG) return fail(503, "Image storage isn't set up yet. Ask your developer to switch on R2 in Cloudflare.");
  const id = Number(params.id);
  const test = await env.DB.prepare("SELECT id FROM tests WHERE id = ?").bind(id).first();
  if (!test) return fail(404, "Test not found.");
  const form = await request.formData();
  const saved = [];
  for (const f of form.getAll("files")) {
    if (typeof f === "string") continue;
    if (!TYPES[f.type]) return fail(400, `${f.name}: only PNG, JPG, WEBP, GIF or SVG images.`);
    if (f.size > 2 * 1024 * 1024) return fail(400, `${f.name}: images must be under 2 MB.`);
    if (!/^[\w.-]{1,80}$/.test(f.name)) return fail(400, `${f.name}: use a plain file name like q1.png.`);
    await env.QIMG.put(`tests/${id}/${f.name}`, f.stream(), { httpMetadata: { contentType: f.type } });
    saved.push(f.name);
  }
  return json({ ok: true, saved });
}
