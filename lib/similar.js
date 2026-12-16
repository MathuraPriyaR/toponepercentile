// Finds past questions that look like a new one, to catch questions that are only
// "twisted" copies (same set-up and wording, different numbers or names).
// Pure functions: no I/O. Used by scripts/pilot/generate.mjs and the unit tests.

const STOP = new Set(("a an the of to in on at by for from with and or is are was were be been being it its this that these those " +
  "as if then than so such which what who whom whose when where how why find calculate determine value given shown figure " +
  "following correct statement statements option options answer above below will would can could may might must shall should " +
  "has have had do does did not no its into upon about between both each any all only also just very").split(" "));

// Lower-case words with numbers, units of LaTeX markup and punctuation stripped, so that
// "a 2 kg block" and "a $5\,\text{kg}$ block" read the same.
export function normalise(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/\\(text|mathrm|mathbf|operatorname)\s*\{([^}]*)\}/g, " $2 ")
    .replace(/\\(frac|sqrt|vec|hat|left|right|cdot|times|quad|,|;|!)/g, " ")
    .replace(/\\[a-z]+/g, (m) => " " + m.slice(1) + " ")     // \mu → mu, \theta → theta
    .replace(/[-+]?\d+(\.\d+)?(e[-+]?\d+)?/g, " # ")          // every number becomes #
    .replace(/[^a-z#]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ");
}

const words = (n) => n.split(" ").filter(Boolean);

// Overlapping runs of k words ("shingles"); set overlap catches copied phrasing.
export function shingles(n, k = 3) {
  const w = words(n), out = new Set();
  if (w.length < k) { if (w.length) out.add(w.join(" ")); return out; }
  for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(" "));
  return out;
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

// Build an index once over many past questions: [{ id, text, source }].
export function buildIndex(items) {
  const docs = [], df = new Map();
  for (const it of items) {
    const n = normalise(it.text);
    if (!n) continue;
    const tf = new Map();
    for (const w of words(n)) tf.set(w, (tf.get(w) || 0) + 1);
    for (const w of tf.keys()) df.set(w, (df.get(w) || 0) + 1);
    docs.push({ id: it.id, source: it.source || "", text: it.text, tf, sh: shingles(n) });
  }
  const N = docs.length || 1, idf = new Map();
  for (const [w, c] of df) idf.set(w, Math.log(1 + N / c));
  const post = new Map();                                      // word → doc indexes (to skip unrelated docs)
  docs.forEach((d, i) => {
    let norm = 0;
    for (const [w, c] of d.tf) norm += (c * idf.get(w)) ** 2;
    d.norm = Math.sqrt(norm) || 1;
    for (const w of d.tf.keys()) { if (!post.has(w)) post.set(w, []); post.get(w).push(i); }
  });
  return { docs, idf, post, N };
}

function cosine(index, tf, norm, d) {
  let dot = 0;
  for (const [w, c] of tf) { const dc = d.tf.get(w); if (dc) { const f = index.idf.get(w) || 0; dot += c * f * dc * f; } }
  return dot / (norm * d.norm);
}

// Closest past questions to `text`. score = the higher of word-overlap (cosine) and phrase-overlap (Jaccard).
export function topMatches(index, text, k = 3) {
  const n = normalise(text);
  const tf = new Map();
  for (const w of words(n)) tf.set(w, (tf.get(w) || 0) + 1);
  let norm = 0;
  for (const [w, c] of tf) norm += (c * (index.idf.get(w) || Math.log(1 + index.N))) ** 2;
  norm = Math.sqrt(norm) || 1;
  const sh = shingles(n), seen = new Set();
  for (const w of tf.keys()) for (const i of index.post.get(w) || []) seen.add(i);
  const scored = [];
  for (const i of seen) {
    const d = index.docs[i];
    const cos = cosine(index, tf, norm, d), jac = jaccard(sh, d.sh);
    scored.push({ id: d.id, source: d.source, text: d.text, cosine: +cos.toFixed(3), jaccard: +jac.toFixed(3), score: +Math.max(cos, jac * 1.5).toFixed(3) });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, k);
}

// Above this score a question is sent to a closer (Claude) look; set from the unit-test examples.
export const SIMILAR_THRESHOLD = 0.6;
