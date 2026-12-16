// Turns the pilot's checked questions into a TOP question sheet (Questions + Test + Review).
// Pure apart from the caller's writeXlsx: unit-tested in tests/unit/pilot-sheet.test.mjs.
import { COLUMNS, TEST_FIELDS, OPTION_LETTERS } from "../../lib/sheet-format.js";
import { validateRows } from "../../lib/bank-import.js";
import { colName } from "../xlsx-write.mjs";

const colOf = (key) => colName(COLUMNS.findIndex((c) => c.key === key));

// q: { topic, type: "Single"|"Numerical", difficulty, question, options: [..], answer, tolerance, solution,
//      review: { blind: "match"|"mismatch"|"settled", blindNote, match: {score, source, id}|null, novelty: "checked"|"index not loaded",
//                graded, flags: [..] } }
// meta: { exam, class, subject, chapter, title, duration, source }
export function pilotSheets(questions, meta) {
  const heads = COLUMNS.map((c) => c.head);
  const styles = Object.fromEntries(COLUMNS.map((c, i) => [colName(i) + "1", c.req ? "headReq" : "head"]));
  const rows = [heads];
  questions.forEach((q, i) => {
    const r = i + 2;
    const o = {
      qid: "", exam: meta.exam, class: meta.class, subject: meta.subject, chapter: meta.chapter, topic: q.topic || "",
      difficulty: q.difficulty, type: q.type, question: q.question, answer: q.answer,
      tolerance: q.type === "Numerical" && q.tolerance ? q.tolerance : "",
      solution: q.solution || "", image: "", source: meta.source,
    };
    if (q.type !== "Numerical") (q.options || []).forEach((t, k) => { o[OPTION_LETTERS[k]] = t; });
    rows.push(COLUMNS.map((c) => (o[c.key] === undefined ? "" : o[c.key])));
    const rv = q.review || {};
    if (rv.blind && rv.blind !== "match") styles[colOf("answer") + r] = "suggested";
    if (rv.graded && Math.abs(rv.graded - q.difficulty) > 1) styles[colOf("difficulty") + r] = "suggested";
    if (rv.match && rv.match.score >= (meta.threshold ?? 0.6)) styles[colOf("question") + r] = "suggested";
  });

  // Same check the Staff panel runs, so the upload can't fail on a row problem.
  const asObjects = rows.slice(1).map((r, i) => ({ __row: i + 2, ...Object.fromEntries(heads.map((h, k) => [h, r[k]])) }));
  const { errors } = validateRows(asObjects);

  const testVals = { title: meta.title, kind: "Chapter test", duration: meta.duration, instructions: meta.instructions || "" };
  const test = {
    name: "Test",
    rows: [["Field", "Value"], ...TEST_FIELDS.map((f) => [f.head, testVals[f.key] ?? ""])],
    widths: [22, 50],
    styles: { A1: "head", B1: "head" },
  };

  const reviewHead = ["Row", "Topic", "Type", "Target level", "Graded level", "Blind solve", "Blind note", "Closest past question (score)", "Novelty check", "Flags", "Coach: OK / edited / dropped", "Coach minutes", "Coach note"];
  const review = {
    name: "Review",
    rows: [reviewHead, ...questions.map((q, i) => {
      const rv = q.review || {};
      return [i + 2, q.topic || "", q.type, q.difficulty, rv.graded ?? "", rv.blind || "", rv.blindNote || "",
        rv.match ? `${rv.match.score} · ${rv.match.source || rv.match.id}` : "", rv.novelty || "", (rv.flags || []).join("; "), "", "", ""];
    })],
    widths: [6, 20, 11, 10, 10, 11, 40, 30, 16, 40, 18, 10, 40],
    freeze: true,
    styles: Object.fromEntries(reviewHead.map((_, i) => [colName(i) + "1", i >= 10 ? "headReq" : "head"])),
    validations: [{ sqref: `K2:K${questions.length + 1}`, list: ["OK", "edited", "dropped"] }],
  };

  return {
    sheets: [{ name: "Questions", rows, widths: COLUMNS.map((c) => c.width || 14), freeze: true, styles }, test, review],
    errors,
  };
}
