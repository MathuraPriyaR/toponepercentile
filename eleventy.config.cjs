const fs = require("fs");
const path = require("path");

// All editable content lives in /content/*.json (edited by Decap CMS at /admin).
// Read fresh on every build so `eleventy --serve` picks up edits.
const readContent = (name) =>
  JSON.parse(fs.readFileSync(path.join(__dirname, "content", `${name}.json`), "utf8"));

module.exports = function (eleventyConfig) {
  for (const name of ["site", "contact", "courses", "team", "method", "results", "testimonials", "faq", "about"]) {
    eleventyConfig.addGlobalData(name, () => readContent(name));
  }
  eleventyConfig.addGlobalData("publishedCourses", () =>
    readContent("courses").courses.filter((c) => c.published !== false)
  );
  eleventyConfig.addWatchTarget("./content/");

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "assets/images/uploads": "assets/images/uploads" });
  eleventyConfig.addPassthroughCopy("admin");
  eleventyConfig.addPassthroughCopy("CNAME");
  // KaTeX (maths in test questions), self-hosted.
  eleventyConfig.addPassthroughCopy({
    "node_modules/katex/dist/katex.min.css": "assets/vendor/katex/katex.min.css",
    "node_modules/katex/dist/katex.min.js": "assets/vendor/katex/katex.min.js",
    "node_modules/katex/dist/contrib/auto-render.min.js": "assets/vendor/katex/contrib/auto-render.min.js",
    "node_modules/katex/dist/contrib/mhchem.min.js": "assets/vendor/katex/contrib/mhchem.min.js",
    "node_modules/katex/dist/fonts": "assets/vendor/katex/fonts",
  });
  eleventyConfig.addPassthroughCopy({ "src/static": "/" });
  // The Staff panel reads question sheets in the browser with the same reader the tests use.
  eleventyConfig.addPassthroughCopy({ "lib/xlsx-read.js": "assets/js/xlsx-read.mjs", "lib/sheet-format.js": "assets/js/sheet-format.mjs" });

  eleventyConfig.addFilter("digits", (s) => String(s || "").replace(/[^0-9]/g, ""));
  eleventyConfig.addFilter("tel", (s) => String(s || "").replace(/[^0-9+]/g, ""));
  eleventyConfig.addFilter("verified", (list) => (list || []).filter((x) => x && x.verified));
  eleventyConfig.addFilter("published", (list) => (list || []).filter((x) => x && x.published !== false));
  eleventyConfig.addFilter("where", (list, key, value) => (list || []).filter((x) => x && x[key] === value));
  eleventyConfig.addFilter("findBy", (list, key, value) => (list || []).find((x) => x[key] === value));
  eleventyConfig.addFilter("whereIn", (list, key, values) =>
    (list || []).filter((x) => (values || []).includes(x[key]))
  );
  eleventyConfig.addFilter("paras", (text) =>
    String(text || "")
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`)
      .join("")
  );
  eleventyConfig.addFilter("youtubeId", (url) => {
    const m = String(url || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : "";
  });
  eleventyConfig.addFilter("json", (v) => JSON.stringify(v));
  eleventyConfig.addFilter("year", () => new Date().getFullYear());
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("prettyDate", (d) => {
    if (!d) return "";
    const dt = new Date(d);
    if (isNaN(dt)) return d;
    return dt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  });

  return {
    dir: { input: "src", includes: "_includes", layouts: "_layouts", output: "_site" },
    templateFormats: ["njk", "md"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
};
