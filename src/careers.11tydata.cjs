const fs = require("fs");
const path = require("path");
// Build /careers/ only when "Hiring > Show page link" is ticked in /admin (content/site.json).
module.exports = () => {
  const site = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "content", "site.json"), "utf8"));
  return site.hiring && site.hiring.show
    ? { permalink: "/careers/" }
    : { permalink: false, eleventyExcludeFromCollections: true };
};
