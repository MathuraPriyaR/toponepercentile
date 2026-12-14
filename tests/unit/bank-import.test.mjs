// The TOP question sheet: reading .xlsx files and checking rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateRows, validateTestSheet, testFromBank, toTime } from "../../lib/bank-import.js";
import { readXlsx } from "../../lib/xlsx-read.js";
import { writeXlsx } from "../../scripts/xlsx-write.mjs";

const base = { __row: 2, Exam: "JEE Main", Class: "11", Subject: "Physics", Chapter: "Laws of Motion", Topic: "Friction", Difficulty: 3 };

test("letters become option numbers; exam marking is filled in", () => {
  const { questions, errors } = validateRows([{ ...base, Type: "Single", Question: "Q?", "Option A": "1", "Option B": "2", "Option C": "3", "Option D": "4", Answer: "c" }]);
  assert.deepEqual(errors, []);
  assert.deepEqual(questions[0].answer, [2]);
  assert.deepEqual(questions[0].options, ["1", "2", "3", "4"]);
  assert.equal(questions[0].marks_correct, 4);
  assert.equal(questions[0].marks_wrong, -1);
});

test("multiple-correct answers accept A,C / A, C / AC and JEE Advanced partial marking", () => {
  for (const a of ["A,C", "A, C", "AC", "c,a"]) {
    const { questions, errors } = validateRows([{ ...base, Exam: "JEE Advanced", Type: "Multiple", Question: "Q", "Option A": "w", "Option B": "x", "Option C": "y", "Option D": "z", Answer: a }]);
    assert.deepEqual(errors, [], a);
    assert.deepEqual(questions[0].answer, [0, 2]);
    assert.equal(questions[0].partial, "jee_adv");
    assert.deepEqual([questions[0].marks_correct, questions[0].marks_wrong], [4, -2]);
  }
});

test("numerical answers with tolerance; marks columns override; a positive minus means minus", () => {
  const { questions, errors } = validateRows([{ ...base, Type: "Numerical", Question: "Q", Answer: "2.5", Tolerance: 0.01, "Marks +": 3, "Marks −": 1 }]);
  assert.deepEqual(errors, []);
  assert.deepEqual(questions[0].answer, { value: 2.5, tol: 0.01 });
  assert.deepEqual([questions[0].marks_correct, questions[0].marks_wrong], [3, -1]);
});

test("every problem is reported with its row and column", () => {
  const { errors } = validateRows([
    { ...base, __row: 2, Type: "Single", Question: "Q", "Option A": "a", "Option B": "b", Answer: "E" },
    { __row: 3, Exam: "JEE Mains", Class: "13", Subject: "Physics", Type: "Single", Question: "", Answer: "" },
    { ...base, __row: 4, Type: "Single", Question: "Q", "Option A": "a", "Option B": "b", Answer: "A,B" },
    { ...base, __row: 5, "Q ID": "X1", Type: "Numerical", Question: "Q", Answer: "abc" },
    { ...base, __row: 6, "Q ID": "X1", Difficulty: 7, Type: "Single", Question: "Q", "Option A": "a", "Option C": "c", Answer: "A" },
  ]);
  const at = (row, col) => errors.find((e) => e.row === row && e.column === col);
  assert.ok(at(2, "Answer"), "answer not an option");
  assert.ok(at(3, "Exam") && at(3, "Class") && at(3, "Chapter") && at(3, "Difficulty") && at(3, "Question") && at(3, "Answer"));
  assert.match(at(4, "Answer").message, /exactly one/);
  assert.ok(at(5, "Answer"));
  assert.ok(at(6, "Q ID") && at(6, "Difficulty") && at(6, "Option B"));
});

test("Test sheet: India time, test type, duration", () => {
  const { test: t, errors } = validateTestSheet([["Title", "JEE Main Mock 7"], ["Test type", "Chapter test"], ["Duration (minutes)", 60], ["Opens at", "2027-01-10 09:00"]]);
  assert.deepEqual(errors, []);
  assert.equal(t.kind, "chapter");
  assert.equal(t.slug, "jee-main-mock-7");
  assert.equal(t.opens_at, Date.parse("2027-01-10T09:00:00+05:30") / 1000);
  assert.equal(toTime(46762.375), Date.parse("2028-01-10T09:00:00+05:30") / 1000); // Excel day number
  assert.ok(validateTestSheet([["Title", ""], ["Duration (minutes)", 0]]).errors.length >= 2);
});

test("a test built from bank questions groups subjects into sections", () => {
  const q = (id, subject) => ({ id, subject, chapter: "C", topic: "", difficulty: 2, class: "11", type: "single", body: "b", options: '["a","b"]', answer: "[0]", marks_correct: 4, marks_wrong: -1, image: id === 2 ? "q2.png" : null });
  const t = testFromBank({ slug: "s", title: "T", duration_min: 10 }, [q(1, "Physics"), q(2, "Chemistry"), q(3, "Physics")]);
  assert.deepEqual(t.sections.map((s) => s.name), ["Physics", "Chemistry"]);
  assert.deepEqual(t.questions.map((x) => x.bank_id), [1, 3, 2]);
  assert.equal(t.questions[2].image, "bank/2/q2.png");
  assert.deepEqual(t.questions[0].answer, [0]);
});

test("xlsx written here reads back the same (strings, numbers, maths)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "top-xlsx-"));
  const file = join(dir, "t.xlsx");
  writeXlsx(file, [
    { name: "Questions", rows: [["Exam", "Question", "Difficulty"], ["JEE Main", "Find $\\frac{1}{2}mv^2$ & <x>", 3], [], ["NEET", "Second", 1]] },
    { name: "Test", rows: [["Title", "Mock"], ["Duration (minutes)", 180]] },
  ]);
  const buf = readFileSync(file);
  const book = await readXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.deepEqual(book.sheets, ["Questions", "Test"]);
  const rows = await book.rows("Questions");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { __row: 2, Exam: "JEE Main", Question: "Find $\\frac{1}{2}mv^2$ & <x>", Difficulty: 3 });
  assert.equal(rows[1].__row, 4);
  assert.deepEqual((await book.cells("test"))[1], ["Duration (minutes)", 180]);
});
