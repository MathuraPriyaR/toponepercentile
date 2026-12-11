// Helpers shared by the auth endpoints.
import { HttpError, now } from "./http.js";
import { createSession } from "./session.js";
import { randomToken, sha256 } from "./crypto.js";
import { sendEmail } from "./email.js";

export const CLASSES = ["Class 9", "Class 10", "Class 11", "Class 12"];

export function requireUser(data) {
  if (!data.user) throw new HttpError(401, "Please log in.");
  return data.user;
}
export function requireApproved(data) {
  const u = requireUser(data);
  if (u.role !== "admin" && u.status !== "approved") throw new HttpError(403, "Your account is waiting for approval.");
  return u;
}

export function isAdminEmail(env, email) {
  return (env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean).includes(email);
}

// Promote listed admins; returns the (possibly updated) user row.
export async function applyAdmin(env, user) {
  if (user.role !== "admin" && isAdminEmail(env, user.email)) {
    await env.DB.prepare("UPDATE users SET role = 'admin', status = 'approved' WHERE id = ?").bind(user.id).run();
    return { ...user, role: "admin", status: "approved" };
  }
  return user;
}

export async function startSession(env, user) {
  return createSession(env, user.id);
}

export async function issueEmailToken(env, userId, purpose, ttlSec) {
  const token = randomToken();
  await env.DB.prepare("INSERT INTO email_tokens (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, purpose, now() + ttlSec).run();
  return token;
}

export async function useEmailToken(env, token, purpose) {
  if (typeof token !== "string" || token.length < 20) throw new HttpError(400, "This link is invalid.");
  const hash = await sha256(token);
  const row = await env.DB.prepare("SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ?").bind(hash, purpose).first();
  if (!row || row.used_at || row.expires_at < now()) throw new HttpError(400, "This link has expired or was already used.");
  await env.DB.prepare("UPDATE email_tokens SET used_at = ? WHERE token_hash = ?").bind(now(), hash).run();
  return row.user_id;
}

export async function sendVerification(env, origin, user) {
  const token = await issueEmailToken(env, user.id, "verify", 3 * 86400);
  await sendEmail(env, {
    to: user.email,
    subject: "Confirm your email for TOP Test Series",
    text: `Hi ${user.name || ""},\n\nPlease confirm your email address:\n${origin}/verify/?token=${token}\n\nThis link works for 3 days. If you did not sign up, you can ignore this email.\n\nTop One Percentile, Adyar`,
  });
}
