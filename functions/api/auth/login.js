import { json, fail, readJson, str, clientIp } from "../../../lib/http.js";
import { verifyPassword } from "../../../lib/crypto.js";
import { publicUser } from "../../../lib/session.js";
import { applyAdmin, startSession } from "../../../lib/auth.js";
import { allow, reset } from "../../../lib/ratelimit.js";

export async function onRequestPost({ request, env }) {
  const b = await readJson(request);
  const email = str(b.email, 254).toLowerCase();
  const password = typeof b.password === "string" ? b.password : "";
  const key = `login:${email}`;
  if (!(await allow(env, `login-ip:${clientIp(request)}`, Number(env.LOGIN_IP_PER_15MIN || 30), 900)) || !(await allow(env, key, 8, 900)))
    return fail(429, "Too many attempts. Please wait 15 minutes, or reset your password.");
  const row = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    if (row && !row.password_hash) return fail(401, "This account uses Google sign-in. Use “Continue with Google”, or set a password with “Forgot password”.");
    return fail(401, "Email or password is incorrect.");
  }
  if (row.status === "blocked") return fail(403, "This account has been blocked. Please contact TOP.");
  await reset(env, key);
  const user = await applyAdmin(env, row);
  return json({ user: publicUser(user) }, 200, { "Set-Cookie": await startSession(env, user) });
}
