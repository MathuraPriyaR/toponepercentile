// Adds a staff (admin) account straight into the database, or resets an existing staff password.
//
//   npm run staff:add                 live database on Cloudflare (the one bound as DB in wrangler.toml)
//   npm run staff:add -- --local      the database on this computer
//
// It asks for the email, name and password in the terminal. The password is typed hidden, scrambled here
// with the same method the site uses (lib/crypto.js), and only the scrambled form is sent to the database.
// Nothing is saved to the repo.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { hashPassword } from "../lib/crypto.js";

if (!process.stdin.isTTY && !process.argv.includes("--persist-to")) {
  console.error("This asks for a password, so run it in the Terminal app (not with ! in Claude Code):\n  npm run staff:add");
  process.exit(1);
}
const local = process.argv.includes("--local");
const pi = process.argv.indexOf("--persist-to");
const persist = pi > -1 ? ["--persist-to", process.argv[pi + 1]] : []; // used by the self-check only

// One reader for every question. While a hidden answer is typed, the echo is switched off.
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
let muted = false;
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => { if (!muted) write(s); else if (s.includes("\n")) write("\n"); };
const lines = rl[Symbol.asyncIterator]();
async function ask(question, { hidden = false } = {}) {
  process.stdout.write(question);
  muted = hidden;
  const { value } = await lines.next();
  muted = false;
  if (hidden && !process.stdin.isTTY) process.stdout.write("\n");
  return (value || "").trim();
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const email = (await ask("Staff email: ")).toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error("That doesn't look like an email address."); process.exit(1); }
const name = await ask("Full name: ");
if (!name) { console.error("A name is needed."); process.exit(1); }
const pw = await ask("Password (at least 8 characters, hidden): ", { hidden: true });
if (pw.length < 8) { console.error("The password must be at least 8 characters."); process.exit(1); }
const pw2 = await ask("Same password again: ", { hidden: true });
if (pw !== pw2) { console.error("The two passwords don't match. Nothing was changed."); process.exit(1); }
rl.close();

const now = Math.floor(Date.now() / 1000);
const hash = await hashPassword(pw);
// New email: create an approved admin. Existing email: make it an approved admin and set the new password.
// Existing sessions for that account are signed out, so the new password takes effect everywhere.
const sql = `
INSERT INTO users (email, name, password_hash, email_verified, status, role, created_at)
VALUES (${q(email)}, ${q(name)}, ${q(hash)}, 1, 'approved', 'admin', ${now})
ON CONFLICT(email) DO UPDATE SET name = excluded.name, password_hash = excluded.password_hash,
  status = 'approved', role = 'admin';
DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${q(email)});
`;

const dir = mkdtempSync(join(tmpdir(), "top-staff-"));
const file = join(dir, "staff.sql");
try {
  writeFileSync(file, sql, { mode: 0o600 });
  execFileSync("npx", ["wrangler", "d1", "execute", "DB", local ? "--local" : "--remote", `--file=${file}`, "--yes", ...persist], { stdio: ["inherit", "ignore", "inherit"] });
  console.log(`\nDone. ${email} can now log in as staff ${local ? "on this computer" : "on the live site"} (Staff panel at /staff/).`);
} catch {
  console.error("\nThe database update failed. Nothing was changed.");
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
