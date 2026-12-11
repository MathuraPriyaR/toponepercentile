// REGRESSION: the WhatsApp enquiry form and every WhatsApp button.
const { test, expect } = require("@playwright/test");
const { WA, courses, watchErrors, captureWindowOpen } = require("../helpers.cjs");

async function submit(page, values) {
  const form = page.locator("form[data-wa-form]").first();
  for (const [name, v] of Object.entries(values)) {
    const el = form.locator(`[name="${name}"]`);
    if ((await el.evaluate((e) => e.tagName)) === "SELECT") await el.selectOption(v);
    else await el.fill(v);
  }
  await form.locator('button[type="submit"]').click();
  return form;
}
const opened = (page) => page.evaluate(() => window.__opened);
const messageOf = (url) => new URL(url).searchParams.get("text");

test.beforeEach(async ({ page }) => { await captureWindowOpen(page); });

test.describe("@mobile enquiry form", () => {
  test("empty form shows an error and does not open WhatsApp", async ({ page }) => {
    await page.goto("/contact/");
    const form = await submit(page, {});
    await expect(form.locator("[data-form-error]")).toBeVisible();
    await expect(form.locator('[name="parent"]')).toHaveAttribute("aria-invalid", "true");
    await expect(form.locator('[name="parent"]')).toBeFocused();
    expect(await opened(page)).toEqual([]);
  });

  test("name without class is rejected", async ({ page }) => {
    await page.goto("/contact/");
    const form = await submit(page, { parent: "Asha" });
    await expect(form.locator("[data-form-error]")).toBeVisible();
    await expect(form.locator('[name="class"]')).toBeFocused();
    expect(await opened(page)).toEqual([]);
  });

  test("spaces only in the name are rejected", async ({ page }) => {
    await page.goto("/contact/");
    await submit(page, { parent: "   ", class: "Class 9" });
    expect(await opened(page)).toEqual([]);
  });

  test("full form builds the complete message", async ({ page }) => {
    await page.goto("/contact/");
    const form = await submit(page, {
      parent: "Asha Kumar", class: "Class 12", course: courses[1].title,
      mode: "Online", message: "Evening batch please & thanks",
    });
    await expect(form.locator("[data-form-error]")).toBeHidden();
    const urls = await opened(page);
    expect(urls).toHaveLength(1);
    expect(urls[0].startsWith(`https://wa.me/${WA}?text=`)).toBe(true);
    expect(messageOf(urls[0])).toBe([
      "Hi Top One Percentile, I'd like to book a free demo class.",
      "",
      "Parent: Asha Kumar",
      "Student's class: Class 12",
      `Course: ${courses[1].title}`,
      "Preferred mode: Online",
      "Message: Evening batch please & thanks",
    ].join("\n"));
  });

  test("optional fields left blank are left out of the message", async ({ page }) => {
    await page.goto("/");
    await submit(page, { parent: "Ravi", class: "Class 10" });
    const text = messageOf((await opened(page))[0]);
    expect(text).toContain("Course: Not sure yet");
    expect(text).not.toContain("Preferred mode");
    expect(text).not.toContain("Message:");
  });

  test("an error clears once the form is fixed", async ({ page }) => {
    await page.goto("/contact/");
    const form = await submit(page, {});
    await expect(form.locator("[data-form-error]")).toBeVisible();
    await submit(page, { parent: "Meena", class: "Class 11" });
    await expect(form.locator("[data-form-error]")).toBeHidden();
    expect(await opened(page)).toHaveLength(1);
  });
});

for (const c of courses) {
  test(`course page /courses/${c.slug}/ preselects its course in the form`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/courses/${c.slug}/`);
    const form = page.locator("form[data-wa-form]").first();
    if (await form.count()) {
      await expect(form.locator('[name="course"]')).toHaveValue(c.title);
      await submit(page, { parent: "Test", class: "Class 11" });
      expect(messageOf((await opened(page))[0])).toContain(`Course: ${c.title}`);
    }
    expect(errors).toEqual([]);
  });
}

test("course cards' Ask on WhatsApp name the right course", async ({ page }) => {
  await page.goto("/courses/");
  for (const c of courses) {
    const card = page.locator(".cc-card", { has: page.locator("h2, h3", { hasText: c.title }) });
    const href = await card.locator('a[href*="wa.me/"]').getAttribute("href");
    expect(decodeURIComponent(href)).toContain(c.title);
  }
});

test("Test Series 'Notify me' asks about the Test Series", async ({ page }) => {
  await page.goto("/");
  const link = page.locator(".ts-top-link");
  if (await link.count()) {
    expect(messageOf(await link.getAttribute("href"))).toMatch(/Test Series/);
    await expect(link).toHaveAttribute("target", "_blank");
  }
});

test("@mobile mobile bottom bar has Email, WhatsApp and Book Demo", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await page.goto("/");
  const bar = page.locator(".mobile-bar");
  await expect(bar).toBeVisible();
  await expect(bar.locator('a[href^="mailto:"]')).toBeVisible();
  await expect(bar.locator(`a[href^="https://wa.me/${WA}?text="]`)).toBeVisible();
  await bar.locator("a", { hasText: "Book Demo" }).click();
  await expect(page).toHaveURL(/\/contact\/#enquire$/);
});
