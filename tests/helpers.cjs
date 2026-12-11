// Shared data for the tests. Values come from content/*.json, so the tests follow CMS edits
// instead of hard-coding phone numbers, emails or course names.
const fs = require("fs");
const path = require("path");

const read = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "content", `${name}.json`), "utf8"));
const contact = read("contact");
const site = read("site");
const courses = read("courses").courses.filter((c) => c.published !== false);
const testimonials = read("testimonials");
const results = read("results");

const WA = contact.whatsapp.replace(/\D/g, "");

// Every page the site builds (the careers page only exists when hiring is switched on).
const PAGES = [
  { path: "/", h1: /Small batches/ },
  { path: "/courses/", h1: /Courses offered/ },
  ...courses.map((c) => ({ path: `/courses/${c.slug}/`, h1: new RegExp(c.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) })),
  { path: "/our-method/" },
  { path: "/faculty/" },
  { path: "/results/" },
  { path: "/about/" },
  { path: "/faq/" },
  { path: "/contact/" },
  { path: "/resources/" },
];

const OLD_URLS = {
  "/programs.html": "/courses/",
  "/faculty.html": "/faculty/",
  "/reviews.html": "/results/",
  "/gallery.html": "/about/",
  "/faq.html": "/faq/",
  "/contact.html": "/contact/",
};

// Collect console errors and failed same-origin requests while a page is open.
function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.hostname === "localhost" && r.status() >= 400) errors.push(`${r.status()} ${u.pathname}`);
  });
  return errors;
}

// Stop window.open from leaving the page, and remember what it was asked to open.
async function captureWindowOpen(page) {
  await page.addInitScript(() => {
    window.__opened = [];
    window.open = (url) => { window.__opened.push(String(url)); return null; };
  });
}

module.exports = { contact, site, courses, testimonials, results, WA, PAGES, OLD_URLS, watchErrors, captureWindowOpen };
