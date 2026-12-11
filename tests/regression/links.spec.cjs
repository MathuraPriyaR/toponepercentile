// REGRESSION: every link on every page.
//   Internal links must open (no 404) and #anchors must exist.
//   WhatsApp, phone, email and map links must be well formed and point at the details in content/contact.json.
//   External sites are only fetched when CHECK_EXTERNAL=1 (they can be slow or flaky).
const { test, expect } = require("@playwright/test");
const { PAGES, WA, contact } = require("../helpers.cjs");

const ids = new Map(); // path -> Set of element ids, cached per path

async function idsOn(page, path) {
  if (!ids.has(path)) {
    await page.goto(path);
    ids.set(path, new Set(await page.locator("[id]").evaluateAll((els) => els.map((e) => e.id))));
  }
  return ids.get(path);
}

for (const p of PAGES) {
  test(`links on ${p.path}`, async ({ page, request }) => {
    await page.goto(p.path);
    const links = await page.locator("a").evaluateAll((as) =>
      as.map((a) => ({ text: (a.textContent || a.getAttribute("aria-label") || "").trim().slice(0, 40), raw: a.getAttribute("href"), href: a.href }))
    );
    expect(links.length).toBeGreaterThan(5);
    const problems = [];
    const checked = new Set();
    let probe = null; // second tab for reading #anchor targets, so this page stays put

    for (const l of links) {
      const where = `"${l.text}" → ${l.raw}`;
      if (!l.raw || l.raw === "#") { problems.push(`empty link: ${where}`); continue; }
      const u = new URL(l.href);

      if (u.protocol === "mailto:") {
        if (decodeURIComponent(u.pathname) !== contact.email) problems.push(`wrong email: ${where}`);
      } else if (u.protocol === "tel:") {
        if (u.pathname.replace(/\D/g, "") !== contact.phone.replace(/\D/g, "")) problems.push(`wrong phone: ${where}`);
      } else if (u.hostname === "wa.me") {
        if (u.pathname !== `/${WA}`) problems.push(`wrong WhatsApp number: ${where}`);
        if (!u.searchParams.get("text")) problems.push(`WhatsApp link without a message: ${where}`);
      } else if (u.hostname === "localhost") {
        const key = u.pathname;
        if (!checked.has(key)) {
          checked.add(key);
          const r = await request.get(key);
          if (r.status() !== 200) problems.push(`${r.status()}: ${where}`);
        }
        if (u.hash && u.hash.length > 1) {
          probe = probe || (await page.context().newPage());
          const set = await idsOn(probe, u.pathname);
          if (!set.has(decodeURIComponent(u.hash.slice(1)))) problems.push(`missing #anchor: ${where}`);
        }
      } else if (/^https?:$/.test(u.protocol)) {
        if (process.env.CHECK_EXTERNAL) {
          const r = await request.get(l.href, { maxRedirects: 5, timeout: 15000 }).catch((e) => ({ status: () => e.message }));
          const s = r.status();
          if (!(s >= 200 && s < 400)) problems.push(`external ${s}: ${where}`);
        }
      } else {
        problems.push(`unexpected link type: ${where}`);
      }
    }
    expect(problems).toEqual([]);
  });
}

test("external links open in a new tab safely", async ({ page }) => {
  const problems = [];
  for (const p of PAGES) {
    await page.goto(p.path);
    const bad = await page.locator('a[href^="http"]').evaluateAll((as) =>
      as.filter((a) => new URL(a.href).hostname !== location.hostname)
        .filter((a) => a.target !== "_blank" || !/noopener/.test(a.rel || ""))
        .map((a) => a.href));
    bad.forEach((h) => problems.push(`${p.path}: ${h}`));
  }
  expect(problems).toEqual([]);
});

test("map link and map embed point at the confirmed address", async ({ page }) => {
  await page.goto("/contact/");
  if (contact.map_link) await expect(page.locator(`a[href="${contact.map_link}"]`).first()).toBeAttached();
  if (contact.map_url) await expect(page.locator("iframe").first()).toHaveAttribute("src", contact.map_url);
});
