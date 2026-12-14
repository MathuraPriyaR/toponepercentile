// Builds the TOP question sheet template and the [SAMPLE] sheet used by the app tests:
//   node scripts/make-template.mjs
//   → src/assets/templates/TOP-questions.xlsx   (downloadable from the Staff panel; no real questions)
//   → tests/fixtures/sample-questions.xlsx      (sample questions only)
import { COLUMNS, TEST_FIELDS, EXAMS, CLASSES, SUBJECTS, TYPES, DIFFICULTY } from "../lib/sheet-format.js";
import { writeXlsx, colName } from "./xlsx-write.mjs";

const heads = COLUMNS.map((c) => c.head);
const headStyles = Object.fromEntries(COLUMNS.map((c, i) => [colName(i) + "1", c.req ? "headReq" : "head"]));
const validations = COLUMNS.map((c, i) => (c.list ? { sqref: `${colName(i)}2:${colName(i)}2000`, list: c.list } : null)).filter(Boolean);
const widths = COLUMNS.map((c) => c.width || 14);
const row = (o) => COLUMNS.map((c) => (o[c.key] === undefined ? "" : o[c.key]));

const example = row({
  qid: "", exam: "JEE Main", class: "11", subject: "Physics", chapter: "Laws of Motion", topic: "Friction", difficulty: 2, type: "Single",
  question: "[EXAMPLE] A block of mass $2\\,\\text{kg}$ rests on a rough floor ($\\mu = 0.5$, $g = 10\\,\\text{m/s}^2$). The least horizontal force that just moves it is",
  A: "5 N", B: "10 N", C: "15 N", D: "20 N", answer: "B", solution: "$F = \\mu m g = 0.5 \\times 2 \\times 10 = 10\\,\\text{N}$", source: "Example row: delete it",
});

const howTo = [
  ["How to fill the TOP question sheet"],
  [],
  ["One row per question on the Questions sheet. Yellow headings must be filled; grey ones are optional."],
  ["Cells filled yellow by Claude were missing in the source: please fill them. Light-orange cells are Claude's suggestions: check them."],
  ["Upload on the Staff panel → Question bank → Upload a sheet. Every problem is listed by row before anything is saved."],
  ["Add a Test sheet (title, duration, …) to turn the questions into a test straight away; leave it out to add them to the bank only."],
  [],
  ["Column", "Required?", "What to write"],
  ...COLUMNS.filter((c) => c.help).map((c) => [c.head, c.req ? "Yes" : "No", c.help + (c.list ? `  Choices: ${c.list.join(", ")}.` : "")]),
  [],
  ["Test sheet (optional)", "Required?", "What to write"],
  ...TEST_FIELDS.map((f) => [f.head, f.req ? "Yes" : "No", f.help]),
  [],
  ["Maths", "", "Write maths between $ signs, using LaTeX: $x^2$, $\\sqrt{2}$, $\\frac{a}{b}$, $\\vec{F}$, $\\Delta H$, $10^{-3}$. Use $$ … $$ for a formula on its own line."],
];
const howStyles = { A1: "title", A8: "head", B8: "head", C8: "head" };
const testHeadRow = 8 + COLUMNS.filter((c) => c.help).length + 2;
howStyles["A" + testHeadRow] = "head"; howStyles["B" + testHeadRow] = "head"; howStyles["C" + testHeadRow] = "head";

const testSheet = (vals) => ({
  name: "Test",
  rows: [["Field", "Value"], ...TEST_FIELDS.map((f) => [f.head, vals[f.key] ?? ""])],
  widths: [22, 50],
  styles: { A1: "head", B1: "head", ...Object.fromEntries(TEST_FIELDS.map((f, i) => ["A" + (i + 2), f.req ? "headReq" : "head"])) },
  validations: [{ sqref: "B3", list: ["Full length", "Chapter test"] }],
});

writeXlsx("src/assets/templates/TOP-questions.xlsx", [
  { name: "Questions", rows: [heads, example], widths, freeze: true, styles: headStyles, validations },
  testSheet({ kind: "Full length" }),
  { name: "How to fill", rows: howTo, widths: [22, 11, 110], styles: howStyles },
]);

// [SAMPLE] sheet for the app tests (and for trying the upload on the test address).
const s = (o) => row({ exam: "JEE Main", class: "11", ...o, question: "[SAMPLE] " + o.question, source: "Sample" });
const sample = [
  s({ subject: "Physics", chapter: "Laws of Motion", topic: "Friction", difficulty: 2, type: "Single", question: "Friction force for $\\mu = 0.5$, $m = 2\\,\\text{kg}$, $g = 10$?", A: "5 N", B: "10 N", C: "15 N", D: "20 N", answer: "B", solution: "$\\mu m g = 10\\,\\text{N}$" }),
  s({ subject: "Physics", chapter: "Kinematics", topic: "Motion in a straight line", difficulty: 1, type: "Numerical", question: "Distance in $5\\,\\text{s}$ from rest with $a = 2\\,\\text{m/s}^2$ (in m)?", answer: 25, tolerance: 0.5 }),
  s({ subject: "Chemistry", chapter: "Some Basic Concepts of Chemistry", topic: "Mole concept", difficulty: 3, type: "Single", question: "Moles in $18\\,\\text{g}$ of water?", A: "0.5", B: "1", C: "2", D: "18", answer: "B" }),
  s({ subject: "Chemistry", chapter: "Chemical Bonding", topic: "Hybridisation", difficulty: 4, type: "Multiple", question: "Which are $sp^3$ hybridised?", A: "$\\text{CH}_4$", B: "$\\text{BF}_3$", C: "$\\text{NH}_3$", D: "$\\text{CO}_2$", answer: "A,C" }),
  s({ subject: "Mathematics", chapter: "Sequences and Series", topic: "AP", difficulty: 5, type: "Single", question: "Sum of the first 10 natural numbers?", A: "45", B: "50", C: "55", D: "60", answer: "C" }),
];
writeXlsx("tests/fixtures/sample-questions.xlsx", [
  { name: "Questions", rows: [heads, ...sample], widths, freeze: true, styles: headStyles },
  testSheet({ title: "Sample bank test", kind: "Full length", duration: 15 }),
]);
// Same sheet with two planted mistakes, for the "every problem is listed" test.
const broken = sample.map((r) => r.slice());
const ci = (k) => COLUMNS.findIndex((c) => c.key === k);
broken[0][ci("answer")] = "E";
broken[2][ci("difficulty")] = "";
writeXlsx("tests/fixtures/sample-questions-errors.xlsx", [{ name: "Questions", rows: [heads, ...broken], widths, styles: headStyles }]);
console.log("Wrote src/assets/templates/TOP-questions.xlsx and tests/fixtures/sample-questions.xlsx (+ -errors)");
