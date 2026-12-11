// npm run dev: rebuilds the site on every change and serves it with the /api functions
// and the local database at http://localhost:8788
import { spawn, execSync } from "node:child_process";

execSync("npx @11ty/eleventy", { stdio: "inherit" });
const kids = [
  spawn("npx", ["@11ty/eleventy", "--watch", "--quiet"], { stdio: "inherit" }),
  spawn("npx", ["wrangler", "pages", "dev", "--port", process.env.PORT || "8788", ...process.argv.slice(2)], { stdio: "inherit" }),
];
const stop = () => { kids.forEach((k) => k.kill("SIGTERM")); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
kids.forEach((k) => k.on("exit", (code) => { if (code) stop(); }));
