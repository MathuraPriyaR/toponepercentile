// Which sign-in options are switched on (the login page hides the Google button otherwise).
// On a local development server only (ENV=local), it also lists the seeded sample accounts
// so the login page can fill them in. The live site never sends these.
import { json } from "../../../lib/http.js";

const SAMPLE_ACCOUNTS = [
  { label: "Sample student", email: "student@local.test", password: "student-pass-123" },
  { label: "Admin", email: "admin@local.test", password: "admin-pass-123" },
  { label: "Waiting for approval", email: "pending@local.test", password: "pending-pass-123" },
];

export const onRequestGet = ({ env }) => json({
  google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  ...(env.ENV === "local" ? { sampleAccounts: SAMPLE_ACCOUNTS } : {}),
});
