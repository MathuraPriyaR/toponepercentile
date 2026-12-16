// Pilot: write a chapter test of ORIGINAL questions with Claude, check them, and save a TOP question sheet.
//
//   npm run pilot                                   → writes the blueprint and prints the cost estimate (no API calls)
//   npm run pilot -- --yes                          → runs it (paid: about $4–8 for 25 questions)
//   npm run pilot -- --chapter "Work, Energy and Power" --count 25 --index "<folder of past-question files>" --yes
//   npm run pilot -- --blueprint "<edited blueprint.json>" --yes
//
// Needs: `ant auth login` (or ANTHROPIC_API_KEY) and the coach's skill files in a private folder
// (default ~/Documents/TOP skills export/combined; override with TOP_PRIVATE_DIR).
// Output goes to ~/Documents/TOP pilot/<date>-<chapter>/ (override with TOP_PILOT_OUT), never into this repo,
// because the sheet holds answers. See docs/pilot.md.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { buildIndex, topMatches, SIMILAR_THRESHOLD } from "../../lib/similar.js";
import { writeXlsx } from "../xlsx-write.mjs";
import { pilotSheets } from "./pilot-sheet.mjs";

// ---------- settings ----------
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : def; };
const flag = (name) => args.includes("--" + name);

const CHAPTER = opt("chapter", "Laws of Motion");
const COUNT = Math.max(5, Math.min(50, Number(opt("count", 25)) || 25));
const CLASS = opt("class", "11");
const SUBJECT = "Physics", EXAM = "JEE Main";
const RUN = flag("yes") && !flag("plan-only");
const MODEL = "claude-opus-5-5";
const PRIVATE = process.env.TOP_PRIVATE_DIR || join(homedir(), "Documents", "TOP skills export", "combined");
const OUT_ROOT = process.env.TOP_PILOT_OUT || join(homedir(), "Documents", "TOP pilot");
const today = new Date().toISOString().slice(0, 10);
const slug = CHAPTER.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const OUT = join(OUT_ROOT, `${today}-${slug}`);
const SOURCE = `TOP original (AI draft, pilot ${today.slice(0, 7)})`;

if (OUT.startsWith(process.cwd())) { console.error("Refusing to write the pilot output inside the repo."); process.exit(1); }

// Topics per chapter (coach can edit blueprint.json instead). Other chapters: list them with --topics "a; b; c".
const DEFAULT_TOPICS = {
  "laws of motion": ["Newton's laws and free-body diagrams", "Friction (static and kinetic)", "Connected bodies, pulleys and constraints", "Pseudo force and accelerating frames (lifts, trains)", "Momentum, impulse and conservation", "Uniform circular motion and banking"],
};

// ---------- blueprint ----------
function makeBlueprint() {
  const topics = (opt("topics") ? opt("topics").split(";").map((s) => s.trim()).filter(Boolean) : DEFAULT_TOPICS[CHAPTER.toLowerCase()]);
  if (!topics) { console.error(`No topic list for "${CHAPTER}". Give one: --topics "topic 1; topic 2; …"`); process.exit(1); }
  const nNum = Math.round(COUNT / 5), nMcq = COUNT - nNum;                       // JEE Main: 20 MCQ + 5 integer per 25
  const spread = [2, 6, 8, 6, 3], total = spread.reduce((a, b) => a + b);         // levels 1..5 for 25
  const levels = [];
  spread.forEach((n, i) => { for (let k = 0; k < Math.round((n * COUNT) / total); k++) levels.push(i + 1); });
  while (levels.length < COUNT) levels.push(3);
  levels.length = COUNT;
  const slots = [];
  for (let i = 0; i < COUNT; i++) slots.push({ slot: i + 1, type: i < nMcq ? "Single" : "Numerical", difficulty: 0, topic: topics[i % topics.length] });
  // easier levels to the MCQs first, integers get a spread too
  const mcqLv = levels.slice().sort((a, b) => a - b), numIdx = [];
  for (let k = 0; k < nNum; k++) numIdx.push(Math.floor(((k + 0.5) * COUNT) / nNum));
  const numLv = numIdx.map((i) => mcqLv[i]);
  numIdx.slice().reverse().forEach((i) => mcqLv.splice(i, 1));
  slots.forEach((s) => { s.difficulty = s.type === "Single" ? mcqLv.shift() : numLv.shift(); });
  return { exam: EXAM, class: CLASS, subject: SUBJECT, chapter: CHAPTER, count: COUNT, duration: Math.round(COUNT * 2.4), slots };
}

// ---------- past-question index (originality check) ----------
function listFiles(p) {
  if (!existsSync(p)) return [];
  if (statSync(p).isFile()) return [p];
  return readdirSync(p).flatMap((f) => listFiles(join(p, f)));
}
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const TEXT_KEYS = ["question", "text", "body", "stem", "question_text", "q"];
function loadIndex(dir) {
  const items = [];
  for (const f of listFiles(dir)) {
    if (!/physics/i.test(f) && !/physics/i.test(dir)) continue;                // this pilot is Physics only
    const name = basename(f), raw = () => readFileSync(f, "utf8");
    try {
      if (/\.jsonl$/i.test(f)) raw().split("\n").filter(Boolean).forEach((l, i) => { const o = JSON.parse(l); const k = TEXT_KEYS.find((k) => o[k]); if (k) items.push({ id: `${name}:${i + 1}`, text: String(o[k]), source: o.source || o.paper || name }); });
      else if (/\.json$/i.test(f)) { const a = JSON.parse(raw()); (Array.isArray(a) ? a : a.questions || []).forEach((o, i) => { const k = TEXT_KEYS.find((k) => o && o[k]); if (k) items.push({ id: `${name}:${i + 1}`, text: String(o[k]), source: o.source || name }); }); }
      else if (/\.csv$/i.test(f)) { const [h, ...rows] = parseCsv(raw()); const ci = (h || []).findIndex((x) => TEXT_KEYS.includes(String(x).trim().toLowerCase())); if (ci >= 0) rows.forEach((r, i) => r[ci] && items.push({ id: `${name}:${i + 2}`, text: r[ci], source: name })); }
    } catch (e) { console.warn(`  skipped ${name}: ${e.message}`); }
  }
  return items;
}

// ---------- Claude calls ----------
const PRICE = { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 };      // claude-opus-5-5, $ per million tokens
const ledger = [];
let client;
function costOf(u) {
  return ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out + (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / 1e6;
}
async function ask(step, { system, user, schema, effort = "high", maxTokens = 32000 }) {
  client ||= new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: user }],
    output_config: { effort, format: { type: "json_schema", schema } },
  });
  const msg = await stream.finalMessage();
  ledger.push({ step, model: msg.model, usage: msg.usage, cost: +costOf(msg.usage).toFixed(4) });
  if (msg.stop_reason === "refusal") throw new Error(`${step}: the model declined (${msg.stop_details?.category || "no category"}).`);
  if (msg.stop_reason === "max_tokens") throw new Error(`${step}: ran out of output room; try fewer questions per batch.`);
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}
const obj = (props, req = Object.keys(props)) => ({ type: "object", properties: props, required: req, additionalProperties: false });
const S = { type: "string" }, I = { type: "integer" };

const Q_SCHEMA = obj({
  slot: I, topic: S, type: { type: "string", enum: ["Single", "Numerical"] }, difficulty: { type: "integer", enum: [1, 2, 3, 4, 5] },
  question: S, options: { type: "array", items: S }, answer: S, solution: S, self_check: S,
});
const WRITE_SCHEMA = obj({ questions: { type: "array", items: Q_SCHEMA } });
const SOLVE_SCHEMA = obj({ answer: S, working: S });
const JUDGE_SCHEMA = obj({ same_question: { type: "boolean" }, reason: S });
const GRADE_SCHEMA = obj({ grades: { type: "array", items: obj({ slot: I, difficulty: { type: "integer", enum: [1, 2, 3, 4, 5] }, reason: S }) } });

const skill = (name) => {
  const p = join(PRIVATE, "skills", name, "SKILL.md");
  if (!existsSync(p)) { console.error(`Missing ${p}. Set TOP_PRIVATE_DIR to the folder holding skills/<name>/SKILL.md.`); process.exit(1); }
  return readFileSync(p, "utf8");
};

const WRITE_SYSTEM = () => `You write ORIGINAL questions for Top One Percentile (TOP), a coaching centre that sells its own JEE Main test series.

The coach's own paper-design skill is below for the house style, the JEE Main pattern, the Class 11/12 syllabus limits and the difficulty meaning. Use it only for those. Ignore everything in it about files, folders (D:\\ paths), the question bank tools, LaTeX/PDF building, answer sheets, sets, asking the teacher questions, and reusing questions from previous-year papers or coaching material: this task only writes new question content.

<coach_skill name="design-jee-mains-question-paper">
${skill("design-jee-mains-question-paper")}
</coach_skill>

Originality (TOP sells these tests, so this matters most):
- Every question must be your own: a new physical situation, new numbers, your own wording and your own distractors.
- Do not reproduce, adapt, re-number or paraphrase any question you remember from JEE/AIEEE papers, NCERT exercises, or any coaching institute's material (FIITJEE, Allen, Aakash, Resonance, etc.) or any book. If an idea feels like a well-known question, change the situation, not just the numbers.
- Standard physics ideas are free to use; the specific question must not be anyone else's.

Format (the answers go into a spreadsheet that the website reads):
- Maths in $…$ with single backslashes, e.g. $\\mu = 0.4$, $5\\,\\text{kg}$, $\\frac{1}{2}mv^2$, $g = 10\\,\\text{m/s}^2$. No \\[ \\] blocks.
- Text only: no figure, diagram or "as shown" situation. Describe any set-up fully in words.
- Single: exactly four options, one correct; answer is the letter A, B, C or D. Distractors come from real mistakes (sign, missed force, wrong frame), and none of them may also be correct.
- Numerical: options is an empty list; the answer is an INTEGER (JEE Main Section B). Choose data so the exact answer is an integer.
- Stay inside the Class ${CLASS} NCERT syllabus for the chapter.
- solution: a short worked solution a student can follow (3–8 lines).
- self_check: recompute the answer a second, independent way (or check limiting cases) and state that it agrees.
- difficulty: the level you were asked for (1 = one fact or formula, about a minute; 3 = a few steps or two linked ideas; 5 = multi-concept or long working).`;

const SOLVE_SYSTEM = `You are an expert JEE Main physics solver. Solve the question independently and carefully. For a Single question answer with one letter (A–D). For a Numerical question answer with the number only. Keep the working short.`;
const JUDGE_SYSTEM = `You compare exam questions for a coaching centre that must not copy other people's questions. Two questions are "the same question" if a teacher would see the new one as a reworded or re-numbered version of the old one: same situation and set-up, same thing asked, same method, even if numbers, names or wording changed. Sharing only a physics idea or a common technique is NOT the same question.`;
const GRADE_SYSTEM = () => `Grade each question's difficulty 1–5 using the coach's rubric below (rate questions, not a paper; ignore the steps about reading PDFs and files).

<coach_skill name="subject-difficulty-grader">
${skill("subject-difficulty-grader")}
</coach_skill>`;

// ---------- checks ----------
const nums = (s) => Number(String(s).replace(/[^0-9eE.+-]/g, ""));
function sameAnswer(q, got) {
  if (q.type === "Numerical") { const a = nums(q.answer), b = nums(got); return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(0.01, Math.abs(a) * 1e-3); }
  const letter = (s) => (String(s).toUpperCase().match(/[A-D]/) || [""])[0];
  return letter(q.answer) !== "" && letter(q.answer) === letter(got);
}
const asText = (q) => q.question + (q.options?.length ? "\n" + q.options.map((o, i) => `${"ABCD"[i]}) ${o}`).join("\n") : "");
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }

function problems(q, want) {
  const p = [];
  if (q.type !== want.type) p.push(`type ${q.type}, asked ${want.type}`);
  if (q.type === "Single" && (q.options?.length !== 4 || !/^[A-D]$/.test(String(q.answer).trim()))) p.push("Single needs 4 options and one letter");
  if (q.type === "Numerical" && !Number.isInteger(nums(q.answer))) p.push("Numerical answer is not an integer");
  if (/as shown|figure|diagram/i.test(q.question)) p.push("refers to a figure");
  return p;
}

// ---------- main ----------
async function main() {
  mkdirSync(OUT, { recursive: true });
  const bpPath = opt("blueprint");
  const bp = bpPath ? JSON.parse(readFileSync(bpPath, "utf8")) : makeBlueprint();
  if (!bpPath) writeFileSync(join(OUT, "blueprint.json"), JSON.stringify(bp, null, 2));

  const indexDir = opt("index", join(PRIVATE, "..", "pc-files"));
  const past = loadIndex(indexDir);
  const index = past.length ? buildIndex(past) : null;

  const levels = [1, 2, 3, 4, 5].map((l) => bp.slots.filter((s) => s.difficulty === l).length);
  console.log(`\nPilot: ${bp.count} original ${EXAM} ${SUBJECT} questions, Class ${bp.class}, ${bp.chapter}`);
  console.log(`  ${bp.slots.filter((s) => s.type === "Single").length} Single + ${bp.slots.filter((s) => s.type === "Numerical").length} Numerical; levels 1–5: ${levels.join(" / ")}`);
  console.log(`  Originality index: ${index ? `${past.length} past Physics questions from ${indexDir}` : `none loaded (${indexDir} not found); novelty will be left for the coach`}`);
  console.log(`  Output: ${OUT}`);
  console.log(`  Estimated cost: about $${(0.2 * bp.count).toFixed(0)}–${(0.32 * bp.count).toFixed(0)} on ${MODEL}.`);
  if (!RUN) { console.log(`\nBlueprint written to ${join(OUT, "blueprint.json")}. Nothing was sent to Claude.\nEdit it if needed, then run:  npm run pilot -- --blueprint "${join(OUT, "blueprint.json")}" --yes\n`); return; }

  // 1. Write, in batches of 5.
  const written = [];
  for (let b = 0; b < bp.slots.length; b += 5) {
    const batch = bp.slots.slice(b, b + 5);
    process.stdout.write(`Writing questions ${b + 1}–${b + batch.length}… `);
    const user = `Chapter: ${bp.chapter} (Class ${bp.class}, ${EXAM} ${SUBJECT}).
Write one question for each slot:
${JSON.stringify(batch, null, 1)}
${written.length ? `\nAlready in this test (do not repeat these situations):\n${written.map((q) => `- [${q.slot}] ${q.question.slice(0, 140)}`).join("\n")}` : ""}`;
    const r = await ask(`write ${b + 1}-${b + batch.length}`, { system: WRITE_SYSTEM(), user, schema: WRITE_SCHEMA });
    for (const s of batch) {
      const q = r.questions.find((x) => x.slot === s.slot) || r.questions[batch.indexOf(s)];
      if (q) written.push({ ...q, slot: s.slot, type: s.type, difficulty: s.difficulty, topic: s.topic, review: { flags: problems(q, s) } });
    }
    console.log("done");
    writeFileSync(join(OUT, "questions.partial.json"), JSON.stringify({ blueprint: bp, questions: written, calls: ledger }, null, 2));  // nothing paid for is lost on a crash
  }

  // 2. Originality: compare with past questions; a close one gets a Claude look, then one rewrite, else it is dropped.
  const dropped = [];
  if (index) {
    console.log("Checking originality…");
    for (const q of written) {
      let m = topMatches(index, asText(q))[0] || null, tries = 0;
      while (m && m.score >= SIMILAR_THRESHOLD) {
        const j = await ask(`judge ${q.slot}`, { system: JUDGE_SYSTEM, effort: "medium", maxTokens: 4000, schema: JUDGE_SCHEMA,
          user: `NEW:\n${asText(q)}\n\nEXISTING (${m.source}):\n${m.text}\n\nIs NEW the same question as EXISTING?` });
        if (!j.same_question) break;
        if (tries++ >= 1) { dropped.push({ slot: q.slot, reason: `still too close to ${m.source} after a rewrite` }); q.dropped = true; break; }
        console.log(`  slot ${q.slot}: too close to ${m.source}; rewriting`);
        const r = await ask(`rewrite ${q.slot}`, { system: WRITE_SYSTEM(), schema: WRITE_SCHEMA,
          user: `Chapter: ${bp.chapter}. Rewrite this slot with a COMPLETELY different situation; the draft was judged a copy of an existing question (${j.reason}).\nSlot: ${JSON.stringify({ slot: q.slot, type: q.type, difficulty: q.difficulty, topic: q.topic })}\nExisting question to stay away from:\n${m.text}` });
        Object.assign(q, r.questions[0], { slot: q.slot, type: q.type, difficulty: q.difficulty, topic: q.topic });
        q.review.flags.push("rewritten for originality");
        m = topMatches(index, asText(q))[0] || null;
      }
      q.review.match = m; q.review.novelty = "checked";
    }
  } else written.forEach((q) => { q.review.novelty = "index not loaded"; });
  const kept = written.filter((q) => !q.dropped);

  // 3. Correctness: blind solve without the key; a second solve if they disagree.
  console.log("Blind-solving each question…");
  await pool(kept, 4, async (q) => {
    const user = `${q.type === "Numerical" ? "Numerical (integer answer)" : "Single correct (A–D)"}:\n${asText(q)}`;
    const a = await ask(`solve ${q.slot}`, { system: SOLVE_SYSTEM, user, schema: SOLVE_SCHEMA, maxTokens: 16000 });
    if (sameAnswer(q, a.answer)) { q.review.blind = "match"; return; }
    const b = await ask(`solve2 ${q.slot}`, { system: SOLVE_SYSTEM, user, schema: SOLVE_SCHEMA, maxTokens: 16000, effort: "xhigh" });
    q.review.blind = sameAnswer(q, b.answer) ? "settled" : "mismatch";
    q.review.blindNote = `solver 1: ${a.answer}; solver 2: ${b.answer}; key: ${q.answer}. ${b.working.slice(0, 300)}`;
    q.review.flags.push(q.review.blind === "settled" ? "solvers split: check the key" : "key disagrees with both solvers");
  });

  // 4. Difficulty, graded separately with the coach's rubric.
  console.log("Grading difficulty…");
  const g = await ask("grade", { system: GRADE_SYSTEM(), effort: "medium", schema: GRADE_SCHEMA,
    user: `JEE Main, Class ${bp.class} ${SUBJECT}, ${bp.chapter}. Grade each question 1–5:\n\n${kept.map((q) => `[slot ${q.slot}] ${asText(q)}\nAnswer: ${q.answer}\nSolution: ${q.solution}`).join("\n\n")}` });
  for (const q of kept) {
    const x = g.grades.find((y) => y.slot === q.slot);
    if (x) { q.review.graded = x.difficulty; if (Math.abs(x.difficulty - q.difficulty) > 1) q.review.flags.push(`graded ${x.difficulty}, target ${q.difficulty}: ${x.reason.slice(0, 120)}`); }
  }

  // 5. Save.
  const meta = { exam: EXAM, class: bp.class, subject: SUBJECT, chapter: bp.chapter, title: `[PILOT] ${bp.chapter} – Chapter test`, duration: bp.duration, source: SOURCE, threshold: SIMILAR_THRESHOLD,
    instructions: `${kept.length} questions. Single correct: +4 / −1. Numerical (integer): +4 / 0.` };
  const { sheets, errors } = pilotSheets(kept, meta);
  const xlsx = join(OUT, `TOP-pilot-${slug}.xlsx`);
  writeXlsx(xlsx, sheets);
  writeFileSync(join(OUT, "questions.json"), JSON.stringify({ blueprint: bp, questions: written, dropped }, null, 2));
  const total = ledger.reduce((s, x) => s + x.cost, 0);
  writeFileSync(join(OUT, "run-log.json"), JSON.stringify({ model: MODEL, date: new Date().toISOString(), totalCost: +total.toFixed(2), perQuestion: +(total / Math.max(1, kept.length)).toFixed(3), calls: ledger }, null, 2));

  const flagged = kept.filter((q) => q.review.flags.length).length;
  console.log(`\nSaved ${xlsx}`);
  console.log(`  ${kept.length} questions kept, ${dropped.length} dropped, ${flagged} flagged for the coach (orange cells, Review sheet).`);
  console.log(`  Blind solve: ${kept.filter((q) => q.review.blind === "match").length} matched first time, ${kept.filter((q) => q.review.blind === "settled").length} settled on a second solve, ${kept.filter((q) => q.review.blind === "mismatch").length} disagree.`);
  if (errors.length) console.log(`  Sheet problems to fix before upload: ${errors.map((e) => `row ${e.row} ${e.column}: ${e.message}`).join("; ")}`);
  console.log(`  Cost: $${total.toFixed(2)} ($${(total / Math.max(1, kept.length)).toFixed(2)} per question). Details in run-log.json.\n`);
}

main().catch((e) => {
  const msg = String(e?.message || e);
  if (/api.?key|auth|credential|401/i.test(msg)) console.error("\nClaude sign-in missing: run `ant auth login` (or set ANTHROPIC_API_KEY) in Terminal, then try again.\n");
  else console.error("\n" + msg + "\n");
  process.exit(1);
});
