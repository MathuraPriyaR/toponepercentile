// Sends email through Resend. Locally (ENV=local) or without an API key, the email is printed
// to the terminal and saved in the dev_outbox table instead.
import { now } from "./http.js";

export async function sendEmail(env, { to, subject, text }) {
  if (env.ENV === "local" || !env.RESEND_API_KEY) {
    console.log(`\n=== EMAIL to ${to}: ${subject}\n${text}\n===\n`);
    if (env.ENV === "local")
      await env.DB.prepare("INSERT INTO dev_outbox (to_email, subject, body, created_at) VALUES (?, ?, ?, ?)")
        .bind(to, subject, text, now()).run();
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM || "Top One Percentile <noreply@toponepercentile.com>", to, subject, text }),
  });
  if (!res.ok) console.error("Email failed", res.status, await res.text());
}
