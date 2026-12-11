// Sends the browser to Google's sign-in page (OAuth code flow with PKCE).
import { randomToken, sha256 } from "../../../../lib/crypto.js";
import { setCookie } from "../../../../lib/session.js";

export async function onRequestGet({ request, env }) {
  const origin = new URL(request.url).origin;
  if (!env.GOOGLE_CLIENT_ID) return Response.redirect(`${origin}/login/?error=google_unavailable`, 302);
  const state = randomToken(16), verifier = randomToken(32);
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: await sha256(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return new Response(null, {
    status: 302,
    headers: { Location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, "Set-Cookie": setCookie(env, "top_oauth", `${state}.${verifier}`, 600) },
  });
}
