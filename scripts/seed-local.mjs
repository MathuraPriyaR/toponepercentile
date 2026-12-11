// Fills the LOCAL database with test accounts and the sample test.
//   npm run db:seed:local                (uses .wrangler/state)
//   node scripts/seed-local.mjs --persist-to .wrangler/test-state
// Accounts (local only):
//   admin@local.test   / admin-pass-123    admin
//   student@local.test / student-pass-123  approved, sample series unlocked
//   pending@local.test / pending-pass-123  waiting for approval
// With --demo (npm run db:seed:local), the sample student also gets several exams, full-length mocks,
// chapter tests, finished attempts and five sample classmates, so every report has data.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hashPassword } from "../lib/crypto.js";
import { validateTest } from "../lib/test-import.js";
import { demoSql } from "./demo-data.mjs";

const persist = process.argv.includes("--persist-to") ? process.argv[process.argv.indexOf("--persist-to") + 1] : null;
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const t = Math.floor(Date.now() / 1000);

const users = [
  ["admin@local.test", "TOP Admin", "Class 12", "admin-pass-123", "approved", "admin"],
  ["student@local.test", "Sample Student", "Class 11", "student-pass-123", "approved", "student"],
  ["pending@local.test", "Pending Student", "Class 10", "pending-pass-123", "pending", "student"],
];
const sql = ["DELETE FROM attempts; DELETE FROM grants; DELETE FROM questions; DELETE FROM tests; DELETE FROM series; DELETE FROM sessions; DELETE FROM email_tokens; DELETE FROM rate_limits; DELETE FROM dev_outbox; DELETE FROM users;"];
for (const [email, name, cls, pw, status, role] of users) {
  sql.push(`INSERT INTO users (email, name, class, password_hash, email_verified, status, role, parent_email, parent_consent_at, created_at)
    VALUES (${q(email)}, ${q(name)}, ${q(cls)}, ${q(await hashPassword(pw))}, 1, ${q(status)}, ${q(role)}, 'parent@local.test', ${t}, ${t});`);
}
sql.push(`INSERT INTO series (id, slug, title, exam, description, created_at) VALUES (1, 'sample-jee-main', 'Sample JEE Main Series', 'JEE_MAIN', 'Sample series for local testing.', ${t});`);
const test = validateTest(JSON.parse(readFileSync(new URL("../tests/fixtures/sample-test.json", import.meta.url))), "JEE_MAIN");
sql.push(`INSERT INTO tests (id, series_id, slug, title, duration_min, instructions, sections, published, created_at)
  VALUES (1, 1, ${q(test.slug)}, ${q(test.title)}, ${test.duration_min}, ${q(test.instructions)}, ${q(JSON.stringify(test.sections))}, 1, ${t});`);
for (const x of test.questions) {
  sql.push(`INSERT INTO questions (test_id, section, number, type, body, options, answer, marks_correct, marks_wrong, partial, subject, topic, solution, image)
    VALUES (1, ${x.section}, ${x.number}, ${q(x.type)}, ${q(x.body)}, ${q(x.options && JSON.stringify(x.options))}, ${q(JSON.stringify(x.answer))},
    ${x.marks_correct}, ${x.marks_wrong}, ${q(x.partial)}, ${q(x.subject)}, ${q(x.topic)}, ${q(x.solution)}, ${q(x.image)});`);
}
sql.push(`INSERT INTO grants (user_id, series_id, granted_by, granted_at) SELECT id, 1, NULL, ${t} FROM users WHERE email = 'student@local.test';`);

if (process.argv.includes("--demo")) sql.push(...demoSql({ q, now: t, studentEmail: "student@local.test" }));

const file = join(mkdtempSync(join(tmpdir(), "top-seed-")), "seed.sql");
writeFileSync(file, sql.join("\n"));
const args = ["wrangler", "d1", "execute", "DB", "--local", `--file=${file}`, ...(persist ? ["--persist-to", persist] : [])];
execFileSync("npx", args, { stdio: "inherit" });
console.log("\nSeeded: admin@local.test / admin-pass-123, student@local.test / student-pass-123, pending@local.test / pending-pass-123");
