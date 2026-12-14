// Answer-key corrections, question statistics and the release checklist:  npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { markQuestion, scoreAttempt } from "../../lib/scoring.js";
import { checkKeyChange, describeChange, describeKey } from "../../lib/key-change.js";
import { itemStats, resultLevel } from "../../lib/item-stats.js";
import { cleanChecklist, missingChecks } from "../../lib/checklist.js";

const opts = JSON.stringify(["1", "2", "3", "4"]);
const single = { id: 1, section: 0, number: 1, type: "single", options: opts, answer: "[1]", marks_correct: 4, marks_wrong: -1, subject: "Physics", topic: "Friction", difficulty: 2 };
const num = { id: 2, section: 0, number: 2, type: "numerical", options: null, answer: '{"value":2.5,"tol":0}', marks_correct: 4, marks_wrong: 0, subject: "Physics", topic: "Work" };

test("single correct with two accepted answers, and a dropped question", () => {
  const two = { ...single, answer: "[1,3]" };
  assert.equal(markQuestion(two, 1).status, "correct");
  assert.equal(markQuestion(two, 3).status, "correct");
  assert.equal(markQuestion(two, 0).status, "wrong");
  const dropped = { ...single, bonus: 1 };
  assert.deepEqual(markQuestion(dropped, undefined), { status: "correct", marks: 4, bonus: true });
  assert.deepEqual(markQuestion(dropped, 0), { status: "correct", marks: 4, bonus: true });
  assert.equal(scoreAttempt([dropped, num], {}).score, 4);
});

test("key change: checked against the question, described for students", () => {
  assert.throws(() => checkKeyChange(single, { answer: [2] }), /reason/);
  assert.throws(() => checkKeyChange(single, { answer: [9], reason: "Typo in key" }), /not in this question/);
  assert.throws(() => checkKeyChange(single, { answer: [1], reason: "Typo in key" }), /Nothing changed/);
  assert.throws(() => checkKeyChange(num, { answer: { value: "" }, reason: "Typo in key" }), /numerical answer/);
  const c = checkKeyChange(single, { answer: [2], reason: "Typo in key", marksWrong: 1 });
  assert.deepEqual(c.after, { answer: [2], marks_correct: 4, marks_wrong: -1, bonus: 0 }, "a positive minus mark is read as negative");
  assert.equal(describeChange("single", c.before, c.after, true), "Answer changed from B to C.");
  assert.equal(describeChange("single", c.before, c.after, false), "Re-marked after a correction.", "no answer given away before release");
  const both = checkKeyChange(single, { answer: [1, 3], reason: "Both are right" });
  assert.match(describeChange("single", both.before, both.after, true), /B or D are all accepted/);
  const drop = checkKeyChange(single, { answer: [1], bonus: true, reason: "Question was wrong" });
  assert.match(describeChange("single", drop.before, drop.after, false), /full marks/);
  const n = checkKeyChange(num, { answer: { value: "2.4", tol: "0.1" }, reason: "Rounding" });
  assert.equal(describeKey("numerical", n.after.answer), "2.4 (±0.1)");
});

// n students: `right` of them answer correctly (the strongest), the rest pick `wrongPick`.
function cohort(n, right, wrongPick, extra = {}) {
  return Array.from({ length: n }, (_, i) => ({
    answers: { 1: { v: i < right ? 1 : wrongPick }, 2: { v: "2.5" }, ...(extra.answers?.(i) || {}) },
    times: { 1: 60, 2: 30 },
  }));
}

test("statistics: counts, option picks, times; no flags with too few students", () => {
  const s = itemStats([single, num], cohort(4, 1, 2));
  const q = s.items[0];
  assert.equal(s.n, 4);
  assert.deepEqual([q.correct, q.wrong, q.skipped, q.pctCorrect], [1, 3, 0, 25]);
  assert.deepEqual(q.picks, [0, 1, 3, 0]);
  assert.equal(q.avgSecs, 60);
  assert.deepEqual(q.flags, [], "4 students are too few to flag anything");
  assert.equal(q.resultLevel, null);
});

test("statistics: a popular wrong option is flagged as a possible wrong key", () => {
  const s = itemStats([single, num], cohort(10, 2, 2));
  const codes = s.items[0].flags.map((f) => f.code);
  assert.ok(codes.includes("key"), JSON.stringify(s.items[0].flags));
  assert.ok(codes.includes("level"), "tagged 2, results look like 5");
  assert.equal(s.items[1].flags.length, 0, "everyone got the numerical right");
  assert.equal(s.flagged, 1);
});

test("statistics: weaker students doing better is flagged; dropped questions are not", () => {
  // The top 3 overall (they got Q2 right) all miss Q1; the bottom 3 get Q1 right.
  const rows = Array.from({ length: 9 }, (_, i) => ({ answers: { 1: { v: i >= 6 ? 1 : 0 }, 2: { v: i < 6 ? "2.5" : "9" } }, times: {} }));
  const big = { ...num, marks_correct: 10 };
  const s = itemStats([single, big], rows);
  assert.ok(s.items[0].flags.some((f) => f.code === "reverse"), JSON.stringify(s.items[0]));
  assert.equal(itemStats([{ ...single, bonus: 1 }, big], rows).items[0].flags.length, 0);
  assert.deepEqual([90, 70, 50, 30, 10].map(resultLevel), [1, 2, 3, 4, 5]);
});

test("release checklist: every item, both difficulties and a name", () => {
  assert.equal(missingChecks({}).length, 7);
  const c = cleanChecklist({ key: true, blind: true, novelty: true, dryrun: "yes", target: "3", graded: 9, by: "  Teacher  " });
  assert.equal(c.dryrun, false, "only true counts");
  assert.equal(c.graded, null, "levels are 1–5");
  assert.equal(c.by, "Teacher");
  assert.equal(missingChecks(c).length, 2);
  assert.deepEqual(missingChecks(cleanChecklist({ key: true, blind: true, novelty: true, dryrun: true, target: 3, graded: 4, by: "T" })), []);
});
