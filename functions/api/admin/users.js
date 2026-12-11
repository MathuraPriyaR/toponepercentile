// All accounts with their unlocked series, newest pending first.
import { json } from "../../../lib/http.js";

export async function onRequestGet({ env }) {
  const { results: users } = await env.DB.prepare(
    `SELECT id, email, name, class, status, role, email_verified, parent_email, parent_consent_at, created_at,
            (password_hash IS NOT NULL) AS has_password, (google_sub IS NOT NULL) AS google
     FROM users ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC`
  ).all();
  const { results: grants } = await env.DB.prepare("SELECT user_id, series_id FROM grants").all();
  return json({
    users: users.map((u) => ({ ...u, series: grants.filter((g) => g.user_id === u.id).map((g) => g.series_id) })),
  });
}
