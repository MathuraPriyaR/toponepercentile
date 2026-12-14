// Question images from the private R2 bucket, only for students who can open that test.
import { fail } from "../../../lib/http.js";
import { requireUser } from "../../../lib/auth.js";
import { accessibleTest } from "../../../lib/tests.js";

export async function onRequestGet({ env, data, params }) {
  const u = requireUser(data);
  if (!env.QIMG) return fail(503, "Image storage isn't set up yet.");
  const parts = params.path || [];
  if (parts[0] !== "tests" || !/^\d+$/.test(parts[1] || "") || parts.length !== 3) return fail(404, "Not found.");
  await accessibleTest(env, u, parts[1]);
  const obj = await env.QIMG.get(parts.join("/"));
  if (!obj) return fail(404, "Image not found.");
  const h = new Headers({ "Cache-Control": "private, max-age=3600" });
  obj.writeHttpMetadata(h);
  return new Response(obj.body, { headers: h });
}
