// Google sends the student back here. Exchange the code, then log in, link or create the account.
import { readCookie, setCookie } from "../../../../lib/session.js";
import { safeEqual } from "../../../../lib/crypto.js";
import { now } from "../../../../lib/http.js";
import { applyAdmin, startSession } from "../../../../lib/auth.js";

function back(origin, path, cookies) {
  const h = new Headers({ Location: `${origin}${path}` });
  cookies.forEach((c) => h.append("Set-Cookie", c));
  return new Response(null, { status: 302, headers: h });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url), origin = url.origin;
  const clear = setCookie(env, "top_oauth", "", 0);
  const [state, verifier] = (readCookie(request, "top_oauth") || "").split(".");
  if (!state || !safeEqual(state, url.searchParams.get("state") || "") || !url.searchParams.get("code"))
    return back(origin, "/login/?error=google_failed", [clear]);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: url.searchParams.get("code"), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/auth/google/callback`, grant_type: "authorization_code", code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) return back(origin, "/login/?error=google_failed", [clear]);
  const { id_token } = await tokenRes.json();
  // The token came straight from Google over TLS, so its claims can be read without re-checking the signature.
  const claims = JSON.parse(atob(id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  const validIss = ["accounts.google.com", "https://accounts.google.com"].includes(claims.iss);
  if (!validIss || claims.aud !== env.GOOGLE_CLIENT_ID || claims.exp < now() || !claims.email_verified)
    return back(origin, "/login/?error=google_failed", [clear]);

  const email = String(claims.email).toLowerCase();
  let row = await env.DB.prepare("SELECT * FROM users WHERE google_sub = ?").bind(claims.sub).first()
    || await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
  if (row) {
    if (row.status === "blocked") return back(origin, "/login/?error=blocked", [clear]);
    row = await env.DB.prepare("UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ? RETURNING *").bind(claims.sub, row.id).first();
  } else {
    row = await env.DB.prepare(
      "INSERT INTO users (email, name, google_sub, email_verified, created_at) VALUES (?, ?, ?, 1, ?) RETURNING *"
    ).bind(email, String(claims.name || "").slice(0, 80), claims.sub, now()).first();
  }
  const user = await applyAdmin(env, row);
  return back(origin, "/account/", [clear, ...(await startSession(env, user))]);
}
