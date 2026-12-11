// Unit tests for the scoring engine:  npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { markQuestion, scoreAttempt } from "../../lib/scoring.js";
import { validateTest } from "../../lib/test-import.js";

const single = { id: 1, section: 0, type: "single", answer: [2], marks_correct: 4, marks_wrong: -1, subject: "Physics", topic: "Kinematics" };
const multi = { id: 2, section: 0, type: "multi", answer: [0, 2, 3], marks_correct: 4, marks_wrong: -2, partial: "jee_adv", subject: "Chemistry", topic: "Bonding" };
const multiNoPartial = { ...multi, id: 3, partial: null };
const num = { id: 4, section: 1, type: "numerical", answer: { value: 2.5, tol: 0.01 }, marks_correct: 4, marks_wrong: 0, subject: "Maths", topic: "Limits" };

test("single correct: JEE Main style +4 / −1", () => {
  assert.deepEqual(markQuestion(single, 2), { status: "correct", marks: 4 });
  assert.deepEqual(markQuestion(single, 1), { status: "wrong", marks: -1 });
  assert.deepEqual(markQuestion(single, undefined), { status: "skipped", marks: 0 });
  assert.deepEqual(markQuestion(single, [2]), { status: "correct", marks: 4 });
});

test("multi correct with JEE Advanced partial marking", () => {
  assert.equal(markQuestion(multi, [0, 2, 3]).marks, 4);
  assert.equal(markQuestion(multi, [3, 0, 2]).marks, 4, "order does not matter");
  assert.deepEqual(markQuestion(multi, [0, 2]), { status: "partial", marks: 2 });
  assert.deepEqual(markQuestion(multi, [3]), { status: "partial", marks: 1 });
  assert.deepEqual(markQuestion(multi, [0, 1]), { status: "wrong", marks: -2 }, "any wrong option → negative");
  assert.deepEqual(markQuestion(multi, []), { status: "skipped", marks: 0 });
});

test("multi correct without partial marking is all or nothing", () => {
  assert.deepEqual(markQuestion(multiNoPartial, [0, 2]), { status: "wrong", marks: -2 });
});

test("numerical answers with tolerance", () => {
  assert.equal(markQuestion(num, 2.5).status, "correct");
  assert.equal(markQuestion(num, "2.51").status, "correct");
  assert.equal(markQuestion(num, "2.52").status, "wrong");
  assert.equal(markQuestion(num, 2.52).marks, 0);
  assert.equal(markQuestion(num, "abc").status, "skipped");
  assert.equal(markQuestion(num, "").status, "skipped");
});

test("attempt totals and topic-wise breakdown", () => {
  const r = scoreAttempt([single, multi, num], { 1: { v: 2 }, 2: { v: [0] }, 4: { v: "7" } }, [{ name: "A" }, { name: "B" }]);
  assert.equal(r.score, 4 + 1 + 0);
  assert.equal(r.max, 12);
  assert.equal(r.correct, 1); assert.equal(r.partial, 1); assert.equal(r.wrong, 1); assert.equal(r.skipped, 0);
  assert.equal(r.bySection.A.score, 5);
  assert.equal(r.bySection.B.wrong, 1);
  assert.equal(r.byTopic["Physics · Kinematics"].correct, 1);
  assert.equal(r.bySubject.Maths.total, 1);
});

test("unattempted test scores zero", () => {
  const r = scoreAttempt([single, multi, num], {});
  assert.equal(r.score, 0); assert.equal(r.skipped, 3);
});

test("import validation catches mistakes", () => {
  const ok = { slug: "mock-01", title: "Mock", duration_min: 60, sections: [{ name: "Physics", subject: "Physics" }],
    questions: [{ type: "single", body: "Q", options: ["a", "b"], answer: 1 }] };
  const v = validateTest(ok, "JEE_MAIN");
  assert.deepEqual(v.questions[0].answer, [1]);
  assert.equal(v.questions[0].marks_correct, 4);
  assert.equal(v.questions[0].marks_wrong, -1);
  assert.throws(() => validateTest({ ...ok, slug: "Bad Slug" }), /slug/);
  assert.throws(() => validateTest({ ...ok, questions: [{ type: "single", body: "Q", options: ["a", "b"], answer: 5 }] }), /Question 1/);
  assert.throws(() => validateTest({ ...ok, questions: [{ type: "numerical", body: "Q", answer: "x" }] }), /number/);
  assert.equal(validateTest({ ...ok, questions: [{ type: "multi", body: "Q", options: ["a", "b", "c"], answer: [0, 1] }] }, "JEE_ADV").questions[0].partial, "jee_adv");
});
