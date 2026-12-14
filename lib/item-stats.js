// Question-by-question statistics for one test, for staff: how many got each question right, which options
// were picked, time taken, whether stronger students did better on it than weaker ones, and automatic flags
// for questions that need a second look (possible wrong key, almost nobody right, mostly skipped, level off).
// Pure function, shared by the server and the unit tests. Marks with the CURRENT key.
import { markQuestion, parseAnswer } from "./scoring.js";

export const MIN_FOR_FLAGS = 5;     // fewer attempts than this: show the numbers, raise no flags
export const MIN_FOR_GROUPS = 9;    // top third vs bottom third needs at least 3 students in each

// Share correct → the level the results suggest (1 easiest … 5 toughest). Rough guide only.
export function resultLevel(p) {
  return p >= 85 ? 1 : p >= 65 ? 2 : p >= 45 ? 3 : p >= 25 ? 4 : 5;
}

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);
const LETTERS = "ABCDEFGHIJ";

// questions: rows from the questions table. attempts: [{ answers: {qid: {v}}, times: {qid: secs} }] (submitted only).
export function itemStats(questions, attempts) {
  const n = attempts.length;
  // Total score per attempt with the current key, to split students into top and bottom thirds.
  const marked = attempts.map((a) => {
    const per = {};
    let total = 0;
    for (const q of questions) { const r = markQuestion(q, a.answers?.[q.id]?.v); per[q.id] = r; total += r.marks; }
    return { per, total, answers: a.answers || {}, times: a.times || {} };
  });
  const ranked = [...marked].sort((x, y) => y.total - x.total);
  const third = Math.floor(n / 3);
  const top = n >= MIN_FOR_GROUPS ? ranked.slice(0, third) : [];
  const bottom = n >= MIN_FOR_GROUPS ? ranked.slice(n - third) : [];
  const rightIn = (group, id) => pct(group.filter((m) => m.per[id].status === "correct").length, group.length);

  const items = questions.map((q) => {
    const key = parseAnswer(q);
    const c = { correct: 0, partial: 0, wrong: 0, skipped: 0 };
    let secs = 0, timed = 0;
    const picks = q.options ? JSON.parse(q.options).map(() => 0) : null;
    const values = {};
    for (const m of marked) {
      c[m.per[q.id].status] += 1;
      const t = m.times[q.id];
      if (t > 0) { secs += t; timed += 1; }
      const v = m.answers[q.id]?.v;
      if (v === undefined || v === null || v === "") continue;
      if (picks) (Array.isArray(v) ? v : [v]).forEach((i) => { if (picks[i] !== undefined) picks[i] += 1; });
      else { const s = String(Number(v)); values[s] = (values[s] || 0) + 1; }
    }
    const answered = n - c.skipped;
    const p = pct(c.correct, n);
    const item = {
      id: q.id, number: q.number, section: q.section, subject: q.subject, chapter: q.chapter || "", topic: q.topic || "",
      difficulty: q.difficulty || null, type: q.type, bonus: !!q.bonus, n, ...c, pctCorrect: p, pctSkipped: pct(c.skipped, n),
      avgSecs: timed ? Math.round(secs / timed) : null, picks,
      commonValues: picks ? null : Object.entries(values).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([value, count]) => ({ value, count })),
      top: top.length ? rightIn(top, q.id) : null, bottom: bottom.length ? rightIn(bottom, q.id) : null,
      resultLevel: n >= MIN_FOR_FLAGS && !q.bonus ? resultLevel(p) : null, flags: [],
    };
    if (q.bonus || n < MIN_FOR_FLAGS) return item;

    const flag = (code, text) => item.flags.push({ code, text });
    // Possible wrong key: a wrong option (or value) is more popular than the key with a large share of the class,
    // or the strongest third mostly chose something else.
    if (picks) {
      const keyMin = Math.min(...key.map((i) => picks[i] ?? 0));
      const best = picks.map((count, i) => ({ i, count })).filter((x) => !key.includes(x.i)).sort((a, b) => b.count - a.count)[0];
      if (best && best.count > keyMin && best.count >= 0.3 * n) {
        flag("key", `${pct(best.count, n)}% chose ${LETTERS[best.i]}, more than the key (${key.map((i) => LETTERS[i]).join(", ")}). Check the key.`);
      } else if (top.length && item.top < 35 && q.type === "single") {
        const topPicks = picks.map(() => 0);
        top.forEach((m) => { const v = m.answers[q.id]?.v; if (Number.isInteger(v)) topPicks[v] += 1; });
        const tb = topPicks.map((count, i) => ({ i, count })).sort((a, b) => b.count - a.count)[0];
        if (tb && !key.includes(tb.i) && tb.count >= top.length / 2) flag("key", `Most of the top third chose ${LETTERS[tb.i]}, not the key. Check the key.`);
      }
    } else {
      const common = item.commonValues[0];
      if (common && !(Math.abs(Number(common.value) - Number(key.value)) <= Number(key.tol || 0) + 1e-9)
        && common.count > c.correct && common.count >= 0.3 * n) {
        flag("key", `${pct(common.count, n)}% answered ${common.value}, more than got it right. Check the key and the tolerance.`);
      }
    }
    if (p < 10 && answered > 0) flag("hard", `Only ${p}% got it right. Check the question, options and key.`);
    if (item.pctSkipped >= 60) flag("skipped", `${item.pctSkipped}% left it out. Check that it is clear and possible in the time.`);
    if (top.length && item.bottom - item.top >= 10) flag("reverse", `Weaker students did better (${item.bottom}%) than stronger ones (${item.top}%). Often a sign of a wrong key or a trick in the wording.`);
    if (q.difficulty && item.resultLevel !== null && Math.abs(item.resultLevel - q.difficulty) >= 2) {
      flag("level", `Tagged level ${q.difficulty}, but results look like level ${item.resultLevel} (${p}% right).`);
    }
    return item;
  });
  return { n, items, flagged: items.filter((i) => i.flags.length).length, minForFlags: MIN_FOR_FLAGS };
}
