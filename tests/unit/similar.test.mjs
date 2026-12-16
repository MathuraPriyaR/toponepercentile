import { test } from "node:test";
import assert from "node:assert/strict";
import { normalise, buildIndex, topMatches, SIMILAR_THRESHOLD } from "../../lib/similar.js";

// [SAMPLE] questions written for these tests only.
const PAST = [
  { id: "p1", text: "A block of mass 4 kg rests on a rough horizontal floor with coefficient of friction 0.3. A horizontal force of 20 N acts on it. Find the acceleration of the block. (g = 10 m/s^2)" },
  { id: "p2", text: "A car takes a turn of radius 50 m on a banked road at 36 km/h. Find the angle of banking for which no friction is needed." },
  { id: "p3", text: "Two masses 3 kg and 5 kg hang over a light frictionless pulley. Find the tension in the string." },
  { id: "p4", text: "The half-life of a radioactive sample is 10 days. What fraction remains after 30 days?" },
];
const index = buildIndex(PAST);

test("numbers and LaTeX are ignored", () => {
  assert.equal(normalise("a $5\\,\\text{kg}$ block, $\\mu = 0.25$"), normalise("a 2 kg block, mu = 0.4"));
});

test("a twisted copy (new numbers, same set-up) scores above the threshold", () => {
  const twisted = "A block of mass $6\\,\\text{kg}$ rests on a rough horizontal floor with coefficient of friction $0.2$. A horizontal force of $30\\,\\text{N}$ acts on it. Find the acceleration of the block. ($g = 10\\,\\text{m/s}^2$)";
  const [m] = topMatches(index, twisted);
  assert.equal(m.id, "p1");
  assert.ok(m.score >= SIMILAR_THRESHOLD, `score ${m.score}`);
});

test("a genuinely different question on the same chapter scores below the threshold", () => {
  const fresh = "A lift accelerates upward at 2 m/s^2. A person standing on a weighing machine inside it reads 72 kg-wt. What is the person's true mass?";
  const [m] = topMatches(index, fresh);
  assert.ok(!m || m.score < SIMILAR_THRESHOLD, `score ${m && m.score}`);
});

test("an unrelated chapter does not match", () => {
  const r = topMatches(index, "Find the de Broglie wavelength of an electron accelerated through 100 V.");
  assert.ok(!r.length || r[0].score < 0.3);
});
