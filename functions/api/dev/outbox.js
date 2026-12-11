// Local development only: the emails that would have been sent (used by the tests).
import { json, fail } from "../../../lib/http.js";
export async function onRequestGet({ env, request }) {
  if (env.ENV !== "local") return fail(404, "Not found.");
  const to = new URL(request.url).searchParams.get("to") || "";
  const { results } = await env.DB.prepare("SELECT * FROM dev_outbox WHERE to_email = ? ORDER BY id DESC LIMIT 10").bind(to.toLowerCase()).all();
  return json({ emails: results });
}
