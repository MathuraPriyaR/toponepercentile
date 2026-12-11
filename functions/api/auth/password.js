// POST { current, password }: change the password (or set one, for accounts made with Google).
// Logs out every other device.
import { json, fail, readJson } from "../../../lib/http.js";
import { requireUser } from "../../../lib/auth.js";
import { hashPassword, verifyPassword, sha256 } from "../../../lib/crypto.js";
import { readCookie, COOKIE } from "../../../lib/session.js";
import { allow } from "../../../lib/ratelimit.js";

export async function onRequestPost({ request, env, data }) {
  const u = requireUser(data);
  const b = await readJson(request);
  if (!(await allow(env, `pw:${u.id}`, 8, 15 * 60))) return fail(429, "Too many attempts. Please wait 15 minutes.");
  const password = typeof b.password === "string" ? b.password : "";
  if (u.password_hash) {
    if (typeof b.current !== "string" || !(await verifyPassword(b.current, u.password_hash)))
      return fail(400, "Your current password is not right.", { field: "current" });
  }
  if (password.length < 8 || password.length > 200) return fail(400, "Password must be at least 8 characters.", { field: "password" });
  await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(password), u.id).run();
  const mine = await sha256(readCookie(request, COOKIE) || "");
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").bind(u.id, mine).run();
  return json({ ok: true });
}
