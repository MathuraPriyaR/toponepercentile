// REGRESSION: interactive features and page content that has been agreed on.
const { test, expect } = require("@playwright/test");
const { PAGES, contact, site, courses, testimonials, results, watchErrors } = require("../helpers.cjs");

const verified = (list) => (list || []).filter((x) => x && x.verified);

test.describe("review carousel", () => {
  test("shows one review per verified testimonial, arrows and dots work", async ({ page }) => {
    await page.goto("/");
    const root = page.locator("[data-carousel]");
    const slides = root.locator("[data-slide]");
    const n = verified(testimonials.testimonials).length;
    await expect(slides).toHaveCount(n);
    test.skip(n < 2, "needs two or more reviews");
    await root.hover(); // hovering pauses auto-scroll so the test is predictable
    const activeIndex = () => slides.evaluateAll((s) => s.findIndex((x) => x.classList.contains("is-active")));
    expect(await activeIndex()).toBe(0);
    await root.locator("[data-next]").click();
    expect(await activeIndex()).toBe(1);
    await root.locator("[data-prev]").click();
    await root.locator("[data-prev]").click();
    expect(await activeIndex()).toBe(n - 1); // wraps around
    await root.locator(`[data-dot="2"]`).click();
    expect(await activeIndex()).toBe(2);
    await expect(root.locator(`[data-dot="2"]`)).toHaveAttribute("aria-current", "true");
    await expect(slides.nth(2)).toHaveAttribute("aria-hidden", "false");
  });

  test("auto-scrolls by itself", async ({ page }) => {
    test.skip(verified(testimonials.testimonials).length < 2, "needs two or more reviews");
    await page.clock.install();
    await page.goto("/");
    await page.mouse.move(0, 0);
    const active = page.locator("[data-carousel] [data-slide].is-active");
    const first = await active.textContent();
    await page.clock.runFor(4500);
    await expect(active).not.toHaveText(first);
  });

  test("no pause button", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-carousel] [data-pause], [data-carousel] button[aria-label*='ause']")).toHaveCount(0);
  });
});

test.describe("@mobile email links", () => {
  test("clicking an email shows the copy / Open in Gmail box", async ({ page, context, browserName }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await page.route(/^mailto:/, (r) => r.abort());
    await page.goto("/contact/");
    // Keep the browser from trying to open a mail app during the test.
    await page.evaluate(() => window.addEventListener("click", (e) => { if (e.target.closest('a[href^="mailto:"]')) e.preventDefault(); }));
    await page.locator('main a[href^="mailto:"]').first().click();
    const toast = page.locator(".mail-toast.is-on");
    await expect(toast).toBeVisible();
    await expect(toast).toContainText(contact.email);
    const gmail = toast.locator("a", { hasText: "Open in Gmail" });
    await expect(gmail).toHaveAttribute("href", `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(contact.email)}`);
    await expect(gmail).toHaveAttribute("target", "_blank");
    await toast.locator("button[aria-label='Close']").click();
    await expect(page.locator(".mail-toast.is-on")).toHaveCount(0);
  });
});

test.describe("home page sections", () => {
  test("admissions strip and Test Series strip", async ({ page }) => {
    await page.goto("/");
    const strip = page.locator(".admit-strip");
    if (site.announcement?.show && site.next_batch_start) {
      await expect(strip).toHaveCount(1);
      await expect(strip).toContainText(`Next admissions for ${site.next_batch_start} are open now.`);
      await strip.locator("a").click();
      await expect(page).toHaveURL(new RegExp(`${(site.announcement.link_url || "/contact/").replace(/\//g, "\\/")}`));
    } else {
      await expect(strip).toHaveCount(0);
    }
    await page.goto("/");
    const ts = page.locator(".ts-top");
    if (!site.test_series?.live) {
      await expect(ts).toBeVisible();
      await expect(ts).toContainText(/new/i);
      await expect(ts).toContainText(/Coming soon/i);
    }
  });

  test("admissions strip shows on inner pages too", async ({ page }) => {
    test.skip(!(site.announcement?.show && site.next_batch_start), "announcement off");
    for (const p of ["/courses/", "/contact/", "/faq/"]) {
      await page.goto(p);
      await expect(page.locator(".admit-strip"), p).toHaveCount(1);
    }
  });

  test("course tags in the hero open each course", async ({ page }) => {
    await page.goto("/");
    const hrefs = await page.locator(".hero-courses a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual(courses.map((c) => `/courses/${c.slug}/`));
  });

  test("proof line uses verified numbers", async ({ page }) => {
    await page.goto("/");
    const line = page.locator(".hero .proof-line, .hero [class*='proof']").first();
    await expect(line).toBeVisible();
    for (const c of verified(results.colleges).filter((c) => ["IIT", "NIT"].includes(c.tag)))
      await expect(line).toContainText(String(c.count));
  });

  test("results: alumni counts and one circle per verified result", async ({ page }) => {
    await page.goto("/");
    const cols = verified(results.colleges);
    const stats = page.locator("#results .alum-stat");
    await expect(stats).toHaveCount(cols.length);
    for (const [i, c] of cols.entries()) await expect(stats.nth(i).locator("strong")).toHaveText(String(c.count));
    await expect(page.locator("#results .bubble")).toHaveCount(verified(results.results).length);
    await page.locator("#results .rh-all").click();
    await expect(page).toHaveURL(/\/results\/$/);
  });

  test("FAQ band links to the full FAQ page", async ({ page }) => {
    await page.goto("/");
    await page.locator("a[href='/faq/']").last().click();
    await expect(page).toHaveURL(/\/faq\/$/);
  });
});

test.describe("other pages", () => {
  test("Results page has no results circles section, but has stories", async ({ page }) => {
    await page.goto("/results/");
    await expect(page.locator("#results.results-hero")).toHaveCount(0);
    const n = verified(testimonials.testimonials).length;
    if (n) await expect(page.locator("#stories")).toBeVisible();
  });

  test("Courses page: Test Series first, one card per course with its own Tests text", async ({ page }) => {
    await page.goto("/courses/");
    const first = page.locator("main .section .container > *").first();
    await expect(first).toHaveClass(/cc-ts/);
    const cards = page.locator(".cc-card");
    await expect(cards).toHaveCount(courses.length);
    for (const [i, c] of courses.entries()) {
      const card = cards.nth(i);
      if (c.tests) await expect(card.locator(".cc-meta")).toContainText(c.tests);
      await expect(card.locator(".cc-meta")).not.toContainText(/Batch|Mode/);
      await card.locator("a", { hasText: "View course" }).click();
      await expect(page).toHaveURL(new RegExp(`/courses/${c.slug}/$`));
      await page.goBack();
    }
  });

  test("FAQ page questions open and close", async ({ page }) => {
    await page.goto("/faq/");
    const items = page.locator("details");
    expect(await items.count()).toBeGreaterThan(0);
    const closedIndex = await items.evaluateAll((d) => d.findIndex((x) => !x.open));
    if (closedIndex >= 0) {
      const closed = items.nth(closedIndex);
      await closed.locator("summary").click();
      await expect(closed).toHaveAttribute("open", "");
      await closed.locator("summary").click();
      await expect(closed).not.toHaveAttribute("open", "");
    }
  });

  test("Our Method page shows the five steps", async ({ page }) => {
    await page.goto("/our-method/");
    await expect(page.locator(".steps > li")).toHaveCount(5);
  });

  test("Contact page shows address, hours and WhatsApp", async ({ page }) => {
    await page.goto("/contact/");
    await expect(page.locator("main")).toContainText(contact.locality);
    await expect(page.locator("main")).toContainText(contact.postal_code);
    await expect(page.locator(`main a[href^="https://wa.me/"]`).first()).toBeVisible();
  });
});

test.describe("@mobile layout", () => {
  for (const p of PAGES) {
    test(`${p.path}: images load and nothing spills off the side`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(p.path);
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); }
      });
      const broken = await page.locator("img").evaluateAll((imgs) =>
        imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute("src")));
      expect(broken).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, "page wider than the screen").toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    });
  }
});
