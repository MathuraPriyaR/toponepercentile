// Answer-key corrections: check a correction against the question, and describe it in words for students.
// Pure functions, shared by the server and the unit tests.
import { parseAnswer } from "./scoring.js";

const LETTERS = "ABCDEFGHIJ";

// "B", "A or C" (single, several accepted), "A, C" (multi), "2.5 (±0.1)" (numerical).
export function describeKey(type, answer) {
  if (type === "numerical") return String(answer.value) + (Number(answer.tol) ? ` (±${answer.tol})` : "");
  const letters = answer.map((i) => LETTERS[i]);
  return type === "single" ? letters.join(" or ") : letters.join(", ");
}

function sameAnswer(type, a, b) {
  if (type === "numerical") return Number(a.value) === Number(b.value) && Number(a.tol || 0) === Number(b.tol || 0);
  const x = [...a].sort(), y = [...b].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// body: { answer, bonus, marksCorrect, marksWrong, reason }
//   answer: single/multi → array of option indexes; numerical → { value, tol }
// Returns { before, after, changed } or throws Error with a message for staff.
export function checkKeyChange(q, body) {
  const before = { answer: parseAnswer(q), marks_correct: q.marks_correct, marks_wrong: q.marks_wrong, bonus: q.bonus ? 1 : 0 };
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  if (reason.length < 5) throw new Error("Write a short reason. Students will see it with the change.");

  let answer;
  if (q.type === "numerical") {
    const a = body.answer || {};
    const value = Number(a.value), tol = a.tol === undefined || a.tol === "" ? 0 : Number(a.tol);
    if (a.value === "" || a.value === null || !Number.isFinite(value)) throw new Error("Enter the correct numerical answer.");
    if (!Number.isFinite(tol) || tol < 0) throw new Error("Tolerance must be 0 or a positive number.");
    answer = { value, tol };
  } else {
    const n = JSON.parse(q.options || "[]").length;
    const picked = Array.isArray(body.answer) ? [...new Set(body.answer.map(Number))].sort((a, b) => a - b) : [];
    if (!picked.length) throw new Error("Tick at least one correct option.");
    if (!picked.every((i) => Number.isInteger(i) && i >= 0 && i < n)) throw new Error("That option is not in this question.");
    answer = picked;
  }

  const num = (v, fallback) => (v === undefined || v === null || v === "" ? fallback : Number(v));
  let marksCorrect = num(body.marksCorrect, q.marks_correct), marksWrong = num(body.marksWrong, q.marks_wrong);
  if (!Number.isFinite(marksCorrect) || marksCorrect <= 0 || marksCorrect > 100) throw new Error("Marks for a correct answer must be above 0.");
  if (!Number.isFinite(marksWrong) || Math.abs(marksWrong) > 100) throw new Error("Marks for a wrong answer must be a number such as -1 or 0.");
  if (marksWrong > 0) marksWrong = -marksWrong;

  const after = { answer, marks_correct: marksCorrect, marks_wrong: marksWrong, bonus: body.bonus ? 1 : 0 };
  const changed = after.bonus !== before.bonus || after.marks_correct !== before.marks_correct || after.marks_wrong !== before.marks_wrong
    || !sameAnswer(q.type, before.answer, after.answer);
  if (!changed) throw new Error("Nothing changed: this is already the key.");
  return { before, after, reason };
}

const sign = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0");

// What a student is told. With answers hidden, only that the question was re-marked.
export function describeChange(type, before, after, showAnswers) {
  if (after.bonus && !before.bonus) return "Dropped: everyone gets full marks for this question.";
  if (!showAnswers) return "Re-marked after a correction.";
  const parts = [];
  if (before.bonus && !after.bonus) parts.push("No longer dropped");
  if (!sameAnswer(type, before.answer, after.answer)) {
    parts.push(type === "single" && after.answer.length > 1
      ? `Now ${describeKey(type, after.answer)} are all accepted (was ${describeKey(type, before.answer)})`
      : `Answer changed from ${describeKey(type, before.answer)} to ${describeKey(type, after.answer)}`);
  }
  if (before.marks_correct !== after.marks_correct || before.marks_wrong !== after.marks_wrong) {
    parts.push(`Marks changed from ${sign(before.marks_correct)} / ${sign(before.marks_wrong)} to ${sign(after.marks_correct)} / ${sign(after.marks_wrong)}`);
  }
  return parts.join(". ") + ".";
}
