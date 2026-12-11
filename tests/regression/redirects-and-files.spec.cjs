// REGRESSION: old URLs, sitemap, robots, 404, CMS admin and structured data.
const { test, expect } = require("@playwright/test");
const { OLD_URLS, PAGES } = require("../helpers.cjs");

for (const [from, to] of Object.entries(OLD_URLS)) {
  test(`old link ${from} forwards to ${to}`, async ({ page }) => {
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to.replace(/\//g, "\\/")}$`), { timeout: 5000 });
  });
}

test("sitemap lists every page and each one opens", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  for (const p of PAGES) expect(paths, `sitemap should include ${p.path}`).toContain(p.path);
  for (const p of paths) expect((await request.get(p)).status(), p).toBe(200);
});

test("robots.txt allows crawling and points at the sitemap", async ({ request }) => {
  const txt = await (await request.get("/robots.txt")).text();
  expect(txt).toMatch(/Sitemap:\s*\S+sitemap\.xml/);
  expect(txt).not.toMatch(/Disallow:\s*\/\s*$/m);
});

test("unknown pages show the 404 page", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist/");
  expect(res.status()).toBe(404);
  await expect(page.locator("a[href='/']").first()).toBeVisible();
});

test("CMS admin page and config are published", async ({ request }) => {
  expect((await request.get("/admin/")).status()).toBe(200);
  const yml = await (await request.get("/admin/config.yml")).text();
  expect(yml).toMatch(/repo:\s*\S+\/toponepercentile/);
});

test("structured data on every page is valid JSON", async ({ page }) => {
  for (const p of PAGES) {
    await page.goto(p.path);
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    for (const b of blocks) expect(() => JSON.parse(b), `${p.path} JSON-LD`).not.toThrow();
  }
});

test("every page has a title, description and canonical link", async ({ page }) => {
  const titles = new Set();
  for (const p of PAGES) {
    await page.goto(p.path);
    const title = await page.title();
    expect(title, p.path).toBeTruthy();
    expect(titles.has(title), `duplicate title on ${p.path}`).toBe(false);
    titles.add(title);
    await expect(page.locator('meta[name="description"]'), p.path).toHaveAttribute("content", /.{30,}/);
    await expect(page.locator('link[rel="canonical"]'), p.path).toHaveAttribute("href", /.+/);
  }
});
