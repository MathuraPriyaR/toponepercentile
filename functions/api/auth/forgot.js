// Always answers the same way, so it does not reveal which emails have accounts.
import { json, readJson, str, clientIp } from "../../../lib/http.js";
import { issueEmailToken } from "../../../lib/auth.js";
import { sendEmail } from "../../../lib/email.js";
import { allow } from "../../../lib/ratelimit.js";

export async function onRequestPost({ request, env }) {
  const email = str((await readJson(request)).email, 254).toLowerCase();
  const okMsg = { ok: true, message: "If an account exists for that email, a reset link is on its way." };
  if (!(await allow(env, `forgot-ip:${clientIp(request)}`, 10, 3600)) || !(await allow(env, `forgot:${email}`, 3, 3600))) return json(okMsg);
  const user = await env.DB.prepare("SELECT id, name, email, status FROM users WHERE email = ?").bind(email).first();
  if (user && user.status !== "blocked") {
    const token = await issueEmailToken(env, user.id, "reset", 3600);
    await sendEmail(env, {
      to: user.email,
      subject: "Reset your TOP Test Series password",
      text: `Hi ${user.name || ""},\n\nUse this link to set a new password (it works for 1 hour):\n${new URL(request.url).origin}/reset/?token=${token}\n\nIf you did not ask for this, you can ignore this email.\n\nTop One Percentile, Adyar`,
    });
  }
  return json(okMsg);
}
