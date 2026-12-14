// Scores an attempt. Pure function, shared by the server and the unit tests.
//
// question: { id, section, type: 'single'|'multi'|'numerical', answer, marks_correct, marks_wrong, partial, subject, topic }
//   answer: single → [i]; multi → [i, j, ...]; numerical → { value, tol }
//   partial: 'jee_adv' → multi-correct partial marking (+1 per correct option chosen when no wrong option is chosen)
//   single with more than one index in answer → any of them is accepted (after a key correction)
//   bonus: 1 → question dropped; everyone gets full marks (status "correct", bonus: true)
// answers: { [questionId]: { v } }  where v is an option index, an array of indexes, or a number/string
//
// Returns { score, max, correct, wrong, partial, skipped, perQuestion: {id: {status, marks}}, bySection, bySubject, byTopic }

export function parseAnswer(q) {
  return typeof q.answer === "string" ? JSON.parse(q.answer) : q.answer;
}

function isBlank(v) {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}

export function markQuestion(q, v) {
  if (q.bonus) return { status: "correct", marks: q.marks_correct, bonus: true };
  const key = parseAnswer(q);
  if (isBlank(v)) return { status: "skipped", marks: 0 };

  if (q.type === "numerical") {
    const n = typeof v === "number" ? v : Number(String(v).trim());
    if (!Number.isFinite(n)) return { status: "skipped", marks: 0 };
    const tol = Number(key.tol || 0);
    return Math.abs(n - Number(key.value)) <= tol + 1e-9
      ? { status: "correct", marks: q.marks_correct }
      : { status: "wrong", marks: q.marks_wrong };
  }

  const chosen = [...new Set((Array.isArray(v) ? v : [v]).map(Number))].sort((a, b) => a - b);
  const right = [...new Set(key.map(Number))].sort((a, b) => a - b);

  if (q.type === "single") {
    return chosen.length === 1 && right.includes(chosen[0])
      ? { status: "correct", marks: q.marks_correct }
      : { status: "wrong", marks: q.marks_wrong };
  }

  // multi
  const allRight = chosen.length === right.length && chosen.every((c, i) => c === right[i]);
  if (allRight) return { status: "correct", marks: q.marks_correct };
  const anyWrong = chosen.some((c) => !right.includes(c));
  if (!anyWrong && q.partial === "jee_adv") return { status: "partial", marks: chosen.length };
  return { status: "wrong", marks: q.marks_wrong };
}

function bucket(map, key) {
  if (!map[key]) map[key] = { score: 0, max: 0, correct: 0, wrong: 0, partial: 0, skipped: 0, total: 0 };
  return map[key];
}

export function scoreAttempt(questions, answers, sections = []) {
  const out = { score: 0, max: 0, correct: 0, wrong: 0, partial: 0, skipped: 0, perQuestion: {}, bySection: {}, bySubject: {}, byTopic: {}, byDifficulty: {} };
  for (const q of questions) {
    const r = markQuestion(q, answers?.[q.id]?.v);
    out.perQuestion[q.id] = r;
    const groups = [
      out,
      bucket(out.bySection, sections[q.section]?.name || `Section ${q.section + 1}`),
      bucket(out.bySubject, q.subject || "General"),
      bucket(out.byTopic, `${q.subject || "General"} · ${q.topic || "General"}`),
    ];
    if (q.difficulty) groups.push(bucket(out.byDifficulty, String(q.difficulty))); // bank questions carry a 1–5 level
    for (const g of groups) {
      g.score += r.marks;
      g.max += q.marks_correct;
      g[r.status] += 1;
      if (g !== out) g.total += 1;
    }
  }
  const round = (o) => { o.score = Math.round(o.score * 100) / 100; };
  round(out);
  [out.bySection, out.bySubject, out.byTopic, out.byDifficulty].forEach((m) => Object.values(m).forEach(round));
  return out;
}
