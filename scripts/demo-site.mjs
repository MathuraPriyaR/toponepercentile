// Demo data on the test site, for showing what students see. Everything is marked Demo / [SAMPLE]:
// made-up arithmetic questions tagged with real syllabus topics, one demo student and five demo classmates.
// None of it is a real TOP test or a real result.
//
//   npm run demo:add        add the demo series, tests, questions and results (once)
//   npm run demo:password   set the demo student's password (run it in the Terminal app; the password is typed hidden)
//   npm run demo:remove     take all of it away again (real students, tests and the question bank are untouched)
//
// Add --local to any of them to use the database on this computer instead of the live one.
// The demo student logs in as student@demo.top.test. Classmates have no password and can't log in.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { hashPassword } from "../lib/crypto.js";
import { demoSql } from "./demo-data.mjs";

const DOMAIN = "demo.top.test";
const STUDENT = `student@${DOMAIN}`;
const PREFIX = "demo-";
const cmd = process.argv[2];
const pi = process.argv.indexOf("--persist-to"); // a throwaway local database, for the self-check
const where = process.argv.includes("--local") || pi > -1 ? "--local" : "--remote";
const persist = pi > -1 ? ["--persist-to", process.argv[pi + 1]] : [];
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function d1(args) {
  return execFileSync("npx", ["wrangler", "d1", "execute", "DB", where, "--yes", ...persist, ...args], { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] });
}
function query(sql) {
  return JSON.parse(d1(["--json", `--command=${sql}`]))[0].results;
}
function runFile(sql) {
  const dir = mkdtempSync(join(tmpdir(), "top-demo-"));
  const file = join(dir, "demo.sql");
  try { writeFileSync(file, sql, { mode: 0o600 }); d1([`--file=${file}`]); } finally { rmSync(dir, { recursive: true, force: true }); }
}

const demoUsers = `(SELECT id FROM users WHERE email LIKE '%@${DOMAIN}')`;
const demoSeries = `(SELECT id FROM series WHERE slug LIKE '${PREFIX}%')`;
const demoTests = `(SELECT id FROM tests WHERE series_id IN ${demoSeries})`;

if (cmd === "add") {
  const [have] = query(`SELECT (SELECT COUNT(*) FROM series WHERE slug LIKE '${PREFIX}%') AS series, (SELECT MAX(id) FROM series) AS s, (SELECT MAX(id) FROM tests) AS t, (SELECT MAX(id) FROM questions) AS q, (SELECT MAX(id) FROM attempts) AS a`);
  if (have.series) { console.error("Demo data is already there. Run npm run demo:remove first to start again."); process.exit(1); }
  // Start the demo ids after whatever is in the database now, on round numbers.
  const after = (n, step) => Math.ceil(((n || 0) + 1) / step) * step;
  const base = { series: after(have.s, 10), test: after(have.t, 100), question: after(have.q, 10000), attempt: after(have.a, 1000) };
  const now = Math.floor(Date.now() / 1000);
  const sql = [`INSERT INTO users (email, name, class, email_verified, status, role, parent_email, parent_consent_at, welcomed_at, created_at)
    VALUES (${q(STUDENT)}, 'Demo Student', 'Class 12', 1, 'approved', 'student', ${q("parent@" + DOMAIN)}, ${now}, ${now}, ${now});`,
    ...demoSql({ q, now, studentEmail: STUDENT, base, domain: DOMAIN, slugPrefix: PREFIX, titleSuffix: " (Demo)" })];
  runFile(sql.join("\n"));
  const [n] = query(`SELECT (SELECT COUNT(*) FROM tests WHERE series_id IN ${demoSeries}) AS tests, (SELECT COUNT(*) FROM questions WHERE test_id IN ${demoTests}) AS questions, (SELECT COUNT(*) FROM attempts WHERE user_id IN ${demoUsers}) AS attempts`);
  console.log(`\nAdded 5 demo series with ${n.tests} tests, ${n.questions} questions and ${n.attempts} results.`);
  console.log(`Demo student: ${STUDENT}. Set its password with: npm run demo:password (in the Terminal app).`);
} else if (cmd === "remove") {
  runFile([
    `DELETE FROM question_reports WHERE user_id IN ${demoUsers} OR test_id IN ${demoTests};`,
    `DELETE FROM key_changes WHERE test_id IN ${demoTests};`,
    `DELETE FROM attempts WHERE user_id IN ${demoUsers} OR test_id IN ${demoTests};`,
    `DELETE FROM questions WHERE test_id IN ${demoTests};`,
    `DELETE FROM tests WHERE series_id IN ${demoSeries};`,
    `DELETE FROM grants WHERE user_id IN ${demoUsers} OR series_id IN ${demoSeries};`,
    `DELETE FROM sessions WHERE user_id IN ${demoUsers};`,
    `DELETE FROM email_tokens WHERE user_id IN ${demoUsers};`,
    `DELETE FROM users WHERE email LIKE '%@${DOMAIN}';`,
    `DELETE FROM series WHERE slug LIKE '${PREFIX}%';`,
  ].join("\n"));
  console.log("\nAll demo data removed.");
} else if (cmd === "password") {
  if (!process.stdin.isTTY) { console.error("This asks for a password, so run it in the Terminal app (not with ! in Claude Code):\n  npm run demo:password"); process.exit(1); }
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  let muted = false;
  const write = rl._writeToOutput.bind(rl);
  rl._writeToOutput = (s) => { if (!muted) write(s); else if (s.includes("\n")) write("\n"); };
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (text) => { process.stdout.write(text); muted = true; const { value } = await lines.next(); muted = false; return (value || "").trim(); };
  const pw = await ask(`New password for ${STUDENT} (at least 8 characters, hidden): `);
  if (pw.length < 8) { console.error("The password must be at least 8 characters."); process.exit(1); }
  const pw2 = await ask("Same password again: ");
  rl.close();
  if (pw !== pw2) { console.error("The two passwords don't match. Nothing was changed."); process.exit(1); }
  const [u] = query(`SELECT COUNT(*) AS n FROM users WHERE email = ${q(STUDENT)}`);
  if (!u.n) { console.error("There is no demo student yet. Run npm run demo:add first."); process.exit(1); }
  runFile(`UPDATE users SET password_hash = ${q(await hashPassword(pw))} WHERE email = ${q(STUDENT)};
DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${q(STUDENT)});`);
  console.log(`\nDone. Log in at /login/ as ${STUDENT} with that password.`);
} else {
  console.error("Use: npm run demo:add | demo:password | demo:remove   (add -- --local for this computer)");
  process.exit(1);
}
