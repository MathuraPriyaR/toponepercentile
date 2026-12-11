// GET: who is logged in.  PATCH: complete or update the profile (name, class, parent email + consent).
import { json, fail, readJson, str, isEmail, now } from "../../../lib/http.js";
import { publicUser } from "../../../lib/session.js";
import { CLASSES, requireUser, sendVerification } from "../../../lib/auth.js";

export const onRequestGet = ({ data }) => json({ user: publicUser(data.user) });

export async function onRequestPatch({ request, env, data }) {
  const u = requireUser(data);
  const b = await readJson(request);
  const name = str(b.name, 80) || u.name, cls = str(b.class, 20) || u.class;
  const parentEmail = str(b.parent_email, 254).toLowerCase() || u.parent_email;
  if (!name) return fail(400, "Please enter the student's name.", { field: "name" });
  if (!CLASSES.includes(cls)) return fail(400, "Please choose the student's class.", { field: "class" });
  if (!isEmail(parentEmail || "")) return fail(400, "Please enter a parent's email address.", { field: "parent_email" });
  let consentAt = u.parent_consent_at;
  if (!consentAt) {
    if (b.consent !== true) return fail(400, "A parent or guardian must agree first.", { field: "consent" });
    consentAt = now();
  }
  const row = await env.DB.prepare(
    "UPDATE users SET name = ?, class = ?, parent_email = ?, parent_consent_at = ? WHERE id = ? RETURNING *"
  ).bind(name, cls, parentEmail, consentAt, u.id).first();
  return json({ user: publicUser(row) });
}

// POST: resend the verification email.
export async function onRequestPost({ request, env, data }) {
  const u = requireUser(data);
  if (!u.email_verified) await sendVerification(env, new URL(request.url).origin, u);
  return json({ ok: true });
}
