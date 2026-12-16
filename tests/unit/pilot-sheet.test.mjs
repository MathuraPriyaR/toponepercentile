import { test } from "node:test";
import assert from "node:assert/strict";
import { pilotSheets } from "../../scripts/pilot/pilot-sheet.mjs";

// [SAMPLE] stand-in for what the model returns; no API calls in tests.
const META = { exam: "JEE Main", class: "11", subject: "Physics", chapter: "Laws of Motion", title: "[PILOT] Laws of Motion", duration: 60, source: "TOP original (AI draft, pilot)" };
const Q = [
  { topic: "Friction", type: "Single", difficulty: 2, question: "[SAMPLE] A $2\\,\\text{kg}$ block … least force?", options: ["5 N", "10 N", "15 N", "20 N"], answer: "B", solution: "$\\mu m g = 10$ N",
    review: { blind: "match", graded: 2, match: { score: 0.2, source: "x" }, novelty: "checked" } },
  { topic: "Momentum", type: "Numerical", difficulty: 4, question: "[SAMPLE] Impulse in N s?", options: [], answer: "12", tolerance: "0.1", solution: "…",
    review: { blind: "mismatch", blindNote: "solver got 6", graded: 2, match: { score: 0.8, source: "PYQ 2024" }, novelty: "checked", flags: ["blind mismatch"] } },
];

test("pilot output is a valid TOP sheet", () => {
  const { sheets, errors } = pilotSheets(Q, META);
  assert.deepEqual(errors, []);
  assert.deepEqual(sheets.map((s) => s.name), ["Questions", "Test", "Review"]);
  const qs = sheets[0];
  assert.equal(qs.rows.length, 3);
  const head = qs.rows[0];
  assert.equal(qs.rows[1][head.indexOf("Answer")], "B");
  assert.equal(qs.rows[2][head.indexOf("Option A")], "");             // Numerical: no options
  assert.equal(qs.rows[2][head.indexOf("Source")], META.source);
});

test("problems are marked orange for the coach", () => {
  const { sheets } = pilotSheets(Q, META);
  const s = sheets[0].styles, head = sheets[0].rows[0];
  const col = (h) => String.fromCharCode(65 + head.indexOf(h));
  assert.equal(s[col("Answer") + "3"], "suggested");      // blind solve disagreed
  assert.equal(s[col("Difficulty") + "3"], "suggested");  // graded 2 vs target 4
  assert.equal(s[col("Question") + "3"], "suggested");    // close to a past question
  assert.equal(s[col("Answer") + "2"], undefined);
});

test("a bad row is reported, not written silently", () => {
  const { errors } = pilotSheets([{ ...Q[0], answer: "E" }], META);
  assert.ok(errors.some((e) => e.column === "Answer"));
});
