// REGRESSION: wording rules agreed with the coach. Nothing invented, no fees, no leftovers.
const { test, expect } = require("@playwright/test");
const { PAGES } = require("../helpers.cjs");

const BANNED = [
  [/₹|\bRs\.?\s?\d|\bfees?\s*:\s*\d/i, "fees are not shown on the site"],
  [/guarantee/i, "no guarantees (CCPA coaching-ad rules)"],
  [/\b100\s?%/, "no 100% claims"],
  [/\bNo\.?\s?1\b|number one/i, "no 'No. 1' claims"],
  [/\bKVPY\b/, "KVPY was discontinued"],
  [/Admissions Open 2024|©\s?2024|©\s?2025/, "old year"],
  [/Please update|coming soon\.\.\.|lorem ipsum|TODO|Test Student|Faculty Name/i, "placeholder text"],
  [/undefined|\[object Object\]|NaN/, "template output error"],
  [/Every student known\. Every gap fixed\./, "line removed by request"],
  [/Every number here can be verified/, "line removed by request"],
  [/One institute, a clear path for every stage/, "heading removed by request"],
];

for (const p of PAGES) {
  test(`${p.path} follows the wording rules`, async ({ page }) => {
    await page.goto(p.path);
    const text = await page.locator("body").innerText();
    const hits = BANNED.filter(([re]) => re.test(text)).map(([re, why]) => `${why}: "${text.match(re)[0]}"`);
    expect(hits).toEqual([]);
  });
}

test("footer shows the current year", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("footer")).toContainText(String(new Date().getFullYear()));
});
