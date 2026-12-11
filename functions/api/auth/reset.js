// Set a new password from an emailed link. Logs out every other device.
import { json, fail, readJson } from "../../../lib/http.js";
import { hashPassword } from "../../../lib/crypto.js";
import { publicUser } from "../../../lib/session.js";
import { useEmailToken, startSession, applyAdmin } from "../../../lib/auth.js";

export async function onRequestPost({ request, env }) {
  const { token, password } = await readJson(request);
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return fail(400, "Password must be at least 8 characters.", { field: "password" });
  const userId = await useEmailToken(env, token, "reset");
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
  const row = await env.DB.prepare("UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ? RETURNING *")
    .bind(await hashPassword(password), userId).first();
  const user = await applyAdmin(env, row);
  return json({ user: publicUser(user) }, 200, { "Set-Cookie": await startSession(env, user) });
}
