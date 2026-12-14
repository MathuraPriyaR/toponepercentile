// Question images from the private R2 bucket, only for people who can open a test that uses them.
//   /api/img/tests/<testId>/<file>   images uploaded for one test
//   /api/img/bank/<bankId>/<file>    images of question-bank questions (shared by every test built from them)
import { fail, HttpError } from "../../../lib/http.js";
import { requireUser } from "../../../lib/auth.js";
import { accessibleTest } from "../../../lib/tests.js";

export async function onRequestGet({ env, data, params }) {
  const u = requireUser(data);
  if (!env.QIMG) return fail(503, "Image storage isn't set up yet.");
  const parts = params.path || [];
  if (!["tests", "bank"].includes(parts[0]) || !/^\d+$/.test(parts[1] || "") || parts.length !== 3) return fail(404, "Not found.");
  if (parts[0] === "tests") await accessibleTest(env, u, parts[1]);
  else if (u.role !== "admin") {
    // Allowed if any test containing this bank question is open to the student.
    const { results } = await env.DB.prepare("SELECT DISTINCT test_id FROM questions WHERE bank_id = ?").bind(Number(parts[1])).all();
    let ok = false;
    for (const r of results) {
      try { await accessibleTest(env, u, r.test_id); ok = true; break; } catch (e) { if (!(e instanceof HttpError)) throw e; }
    }
    if (!ok) return fail(404, "Not found.");
  }
  const obj = await env.QIMG.get(parts.join("/"));
  if (!obj) return fail(404, "Image not found.");
  const h = new Headers({ "Cache-Control": "private, max-age=3600" });
  obj.writeHttpMetadata(h);
  return new Response(obj.body, { headers: h });
}
