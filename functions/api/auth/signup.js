import { json, fail, readJson, str, isEmail, now, clientIp } from "../../../lib/http.js";
import { hashPassword } from "../../../lib/crypto.js";
import { publicUser } from "../../../lib/session.js";
import { CLASSES, applyAdmin, startSession, sendVerification } from "../../../lib/auth.js";
import { allow } from "../../../lib/ratelimit.js";

export async function onRequestPost({ request, env }) {
  if (!(await allow(env, `signup:${clientIp(request)}`, Number(env.SIGNUP_PER_HOUR || 10), 3600))) return fail(429, "Too many sign-ups from this network. Try again in an hour.");
  const b = await readJson(request);
  const name = str(b.name, 80), email = str(b.email, 254).toLowerCase(), cls = str(b.class, 20);
  const parentEmail = str(b.parent_email, 254).toLowerCase(), password = typeof b.password === "string" ? b.password : "";
  if (!name) return fail(400, "Please enter the student's name.", { field: "name" });
  if (!isEmail(email)) return fail(400, "Please enter a valid email address.", { field: "email" });
  if (!CLASSES.includes(cls)) return fail(400, "Please choose the student's class.", { field: "class" });
  if (password.length < 8 || password.length > 200) return fail(400, "Password must be at least 8 characters.", { field: "password" });
  if (!isEmail(parentEmail)) return fail(400, "Please enter a parent's email address.", { field: "parent_email" });
  if (b.consent !== true) return fail(400, "A parent or guardian must agree before the account is created.", { field: "consent" });

  const exists = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (exists) return fail(409, "An account with this email already exists. Please log in.", { field: "email" });

  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO users (email, name, class, password_hash, parent_email, parent_consent_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
  ).bind(email, name, cls, await hashPassword(password), parentEmail, t, t).first();
  const user = await applyAdmin(env, row);
  await sendVerification(env, new URL(request.url).origin, user);
  return json({ user: publicUser(user) }, 201, { "Set-Cookie": await startSession(env, user) });
}
