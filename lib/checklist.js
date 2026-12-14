// Release checklist: what must be true before a test is made visible to students.
// Pure functions, shared by the server and the unit tests.
export const CHECKS = [
  ["key", "Answer key recomputed from the worked solutions, question by question"],
  ["blind", "A second teacher solved the paper without the key, and every difference is settled"],
  ["novelty", "Checked for repeats: no question copied unchanged from a paper these students have already seen"],
  ["dryrun", "Dry run on a phone and a laptop: every question, picture and formula shows correctly, and the timer and marks are right"],
];

const level = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };

// Clean what the Staff panel sends: { key, blind, novelty, dryrun, target, graded, by }.
export function cleanChecklist(b) {
  const c = {};
  CHECKS.forEach(([k]) => { c[k] = b?.[k] === true; });
  c.target = level(b?.target);
  c.graded = level(b?.graded);
  c.by = typeof b?.by === "string" ? b.by.trim().slice(0, 80) : "";
  return c;
}

// What is still missing, in words (empty = ready to publish).
export function missingChecks(c) {
  const out = CHECKS.filter(([k]) => !c?.[k]).map(([, text]) => text);
  if (!c?.target) out.push("Target difficulty (1–5)");
  if (!c?.graded) out.push("Difficulty as graded after the paper was made (1–5)");
  if (!c?.by) out.push("Name of the person signing it off");
  return out;
}
