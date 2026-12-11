// Cookie sessions stored in D1. The cookie holds a random token; the database holds only its hash.
import { randomToken, sha256 } from "./crypto.js";
import { now } from "./http.js";

export const COOKIE = "top_session";
const DAYS = 30;

function cookie(env, name, value, maxAge, httpOnly = true) {
  const secure = env.ENV === "local" ? "" : " Secure;";
  return `${name}=${value}; Path=/;${httpOnly ? " HttpOnly;" : ""}${secure} SameSite=Lax; Max-Age=${maxAge}`;
}
// "top_li" is a harmless flag (no secret) that lets the public pages show "My tests" without an API call.
const FLAG = "top_li";

export function readCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}

export function setCookie(env, name, value, maxAge) { return cookie(env, name, value, maxAge); }

export async function createSession(env, userId) {
  const token = randomToken();
  const t = now();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, t + DAYS * 86400, t).run();
  // Tidy up this user's expired sessions.
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, t).run();
  return [cookie(env, COOKIE, token, DAYS * 86400), cookie(env, FLAG, "1", DAYS * 86400, false)];
}

export async function sessionUser(env, request) {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(await sha256(token), now()).first();
}

export async function destroySession(env, request) {
  const token = readCookie(request, COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return [cookie(env, COOKIE, "", 0), cookie(env, FLAG, "", 0, false)];
}

// What the browser is allowed to see about a user.
export function publicUser(u) {
  return u && {
    id: u.id, email: u.email, name: u.name, class: u.class, status: u.status, role: u.role,
    emailVerified: !!u.email_verified, hasPassword: !!u.password_hash, google: !!u.google_sub,
    profileComplete: !!(u.name && u.class && u.parent_consent_at),
    parentEmail: u.parent_email || null, welcomed: !!u.welcomed_at,
  };
}
