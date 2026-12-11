// SMOKE: a quick "is the site basically working?" check. Run after every change and every deploy.
//   npm run test:smoke
const { test, expect } = require("@playwright/test");
const { PAGES, WA, site, watchErrors, captureWindowOpen } = require("../helpers.cjs");

test.describe("@smoke pages load", () => {
  for (const p of PAGES) {
    test(`${p.path} loads with a heading and no errors`, async ({ page }) => {
      const errors = watchErrors(page);
      const res = await page.goto(p.path);
      expect(res.status(), "HTTP status").toBe(200);
      const h1 = page.locator("h1");
      await expect(h1).toHaveCount(1);
      if (p.h1) await expect(h1).toHaveText(p.h1);
      await expect(page.locator("header.site-header")).toBeVisible();
      await expect(page.locator("footer.site-footer")).toBeVisible();
      expect(errors, "console errors or missing files").toEqual([]);
    });
  }
});

test.describe("@smoke navigation", () => {
  test("every main menu item opens its page", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop menu; mobile menu is covered below");
    await page.goto("/");
    const links = await page.locator("#site-nav ul a").evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute("href")]));
    expect(links.map((l) => l[0])).toEqual(["Home", "Courses", "Our Method", "Faculty", "Results", "About", "FAQ", "Contact"]);
    for (const [label, href] of links) {
      await page.goto("/");
      await page.locator("#site-nav ul a", { hasText: new RegExp(`^${label}$`) }).click();
      await expect(page).toHaveURL(new RegExp(`${href.replace(/\//g, "\\/")}$`));
      await expect(page.locator(`#site-nav a[aria-current="page"]`)).toHaveText(label);
    }
  });

  test("mobile menu opens and closes", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await page.goto("/");
    const toggle = page.locator("[data-nav-toggle]");
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#site-nav a", { hasText: "Courses" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  test("Book a Free Demo goes to the enquiry form", async ({ page }) => {
    await page.goto("/");
    await page.locator(".hero a", { hasText: "Book a Free Demo" }).first().click();
    await expect(page).toHaveURL(/\/contact\/#enquire$/);
    await expect(page.locator("#enquire form[data-wa-form]")).toBeVisible();
  });
});

test.describe("@smoke WhatsApp", () => {
  test("home enquiry form opens WhatsApp with the details filled in", async ({ page }) => {
    await captureWindowOpen(page);
    await page.goto("/");
    const form = page.locator("form[data-wa-form]").first();
    await form.locator('[name="parent"]').fill("Smoke Test Parent");
    await form.locator('[name="class"]').selectOption("Class 11");
    await form.locator('button[type="submit"]').click();
    const opened = await page.evaluate(() => window.__opened);
    expect(opened).toHaveLength(1);
    const url = new URL(opened[0]);
    expect(url.origin + url.pathname).toBe(`https://wa.me/${WA}`);
    const text = url.searchParams.get("text");
    expect(text).toContain("Parent: Smoke Test Parent");
    expect(text).toContain("Student's class: Class 11");
  });

  test("WhatsApp buttons use the right number", async ({ page }) => {
    await page.goto("/");
    const hrefs = await page.locator('a[href*="wa.me/"]').evaluateAll((as) => as.map((a) => a.href));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h).toMatch(new RegExp(`^https://wa\\.me/${WA}\\?text=.+`));
  });
});

test.describe("@smoke home page essentials", () => {
  test("hero, admissions, results, courses, FAQ and form are present", async ({ page }) => {
    await page.goto("/");
    if (site.announcement?.show && site.next_batch_start)
      await expect(page.locator(".admit-strip")).toContainText(`Next admissions for ${site.next_batch_start}`);
    await expect(page.locator("[data-carousel] [data-slide]").first()).toBeVisible();
    await expect(page.locator("#results")).toBeVisible();
    await expect(page.locator("#courses .course-tile").first()).toBeVisible();
    await expect(page.locator("form[data-wa-form]").first()).toBeVisible();
  });
});
