import { json } from "../../../lib/http.js";
import { destroySession } from "../../../lib/session.js";
export async function onRequestPost({ request, env }) {
  return json({ ok: true }, 200, { "Set-Cookie": await destroySession(env, request) });
}
