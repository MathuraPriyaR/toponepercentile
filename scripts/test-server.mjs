// Starts a throwaway copy of the site + API + database for the app tests (port 8789).
import { execSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";

const PERSIST = ".wrangler/test-state";
const run = (cmd) => execSync(cmd, { stdio: "inherit" });
rmSync(PERSIST, { recursive: true, force: true });
run("npx @11ty/eleventy --quiet");
run("npm run build:worker --silent");
run(`npx wrangler d1 migrations apply DB --local --persist-to ${PERSIST}`);
run(`node scripts/seed-local.mjs --persist-to ${PERSIST}`);
const child = spawn("npx", ["wrangler", "dev", "--port", "8789", "--persist-to", PERSIST,
  "--var", "ENV:local", "--var", "ADMIN_EMAILS:admin@local.test", "--var", "SIGNUP_PER_HOUR:1000", "--var", "LOGIN_IP_PER_15MIN:1000"], { stdio: "inherit" });
const stop = () => { child.kill("SIGTERM"); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
