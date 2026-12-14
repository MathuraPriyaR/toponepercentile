// PATCH { checklist?, published?, answersReleased? }   DELETE: remove a test (only if nobody has taken it).
// A test can be made visible only once its release checklist is complete (lib/checklist.js).
import { json, fail, readJson, now } from "../../../../../lib/http.js";
import { cleanChecklist, missingChecks } from "../../../../../lib/checklist.js";

export async function onRequestPatch({ request, env, params, data }) {
  const b = await readJson(request);
  const id = Number(params.id);
  const test = await env.DB.prepare("SELECT id, checklist FROM tests WHERE id = ?").bind(id).first();
  if (!test) return fail(404, "Test not found.");
  let checklist = JSON.parse(test.checklist || "{}");
  if (b.checklist && typeof b.checklist === "object") {
    checklist = { ...cleanChecklist(b.checklist), at: now(), byUser: data.user.id };
    await env.DB.prepare("UPDATE tests SET checklist = ? WHERE id = ?").bind(JSON.stringify(checklist), id).run();
  }
  if (b.published === true) {
    const missing = missingChecks(checklist);
    if (missing.length) return fail(409, "Finish the release checklist before students can see this test.", { missing });
  }
  if (typeof b.published === "boolean") await env.DB.prepare("UPDATE tests SET published = ? WHERE id = ?").bind(b.published ? 1 : 0, id).run();
  if (typeof b.answersReleased === "boolean") await env.DB.prepare("UPDATE tests SET answers_released = ? WHERE id = ?").bind(b.answersReleased ? 1 : 0, id).run();
  return json({ ok: true, checklist, missing: missingChecks(checklist) });
}

export async function onRequestDelete({ env, params }) {
  const id = Number(params.id);
  const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE test_id = ?").bind(id).first();
  if (used.n) return fail(409, "Students have taken this test. Unpublish it instead of deleting it.");
  await env.DB.prepare("DELETE FROM tests WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
