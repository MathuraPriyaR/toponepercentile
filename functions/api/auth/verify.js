import { json, readJson } from "../../../lib/http.js";
import { useEmailToken } from "../../../lib/auth.js";
export async function onRequestPost({ request, env }) {
  const { token } = await readJson(request);
  const userId = await useEmailToken(env, token, "verify");
  await env.DB.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").bind(userId).run();
  return json({ ok: true });
}
