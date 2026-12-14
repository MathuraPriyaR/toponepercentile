// Student accounts, access control and the online test engine.
//   npm run test:app   (starts a throwaway local server + database on port 8789)
const { test, expect, request: pwRequest } = require("@playwright/test");

const BASE = "http://localhost:8789";
const ORIGIN = { Origin: BASE };
const STUDENT = { email: "student@local.test", password: "student-pass-123" };
const ADMIN = { email: "admin@local.test", password: "admin-pass-123" };

// A fresh API client with its own cookies, logged in as `who` (or anonymous).
async function client(who) {
  const ctx = await pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: ORIGIN });
  if (who) {
    const r = await ctx.post("/api/auth/login", { data: who });
    expect(r.status(), `login ${who.email}`).toBe(200);
  }
  return ctx;
}
function newStudent(ctx, email) {
  return ctx.post("/api/auth/signup", { data: {
    name: "New Student", email, password: "new-pass-123", class: "Class 11", parent_email: "parent@x.test", consent: true } });
}
// Sign up a student, approve them and unlock the sample series.
async function approvedStudent(email) {
  const a = await client(ADMIN);
  const s = await client();
  const { user } = await (await newStudent(s, email)).json();
  await a.patch(`/api/admin/users/${user.id}`, { data: { status: "approved" } });
  await a.post("/api/admin/grants", { data: { userId: user.id, seriesId: 1 } });
  return { a, s, user };
}
// Every test needs its release checklist done before it can be made visible.
const CHECKED = { key: true, blind: true, novelty: true, dryrun: true, target: 3, graded: 3, by: "Test teacher" };
async function publish(a, testId) {
  const r = await a.patch(`/api/admin/tests/${testId}`, { data: { checklist: CHECKED, published: true } });
  expect(r.status(), "publish").toBe(200);
}
async function uiLogin(page, who) {
  await page.goto("/login/");
  await page.fill("#li-email", who.email);
  await page.fill("#li-pw", who.password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/account/");
}

test.describe("sign-up and login", () => {
  test("sign-up validates the form and needs parent consent", async () => {
    const c = await client();
    const base = { name: "A", email: "a1@x.test", password: "longenough", class: "Class 11", parent_email: "p@x.test" };
    expect((await (await c.post("/api/auth/signup", { data: { ...base, consent: false } })).json()).field).toBe("consent");
    expect((await (await c.post("/api/auth/signup", { data: { ...base, password: "short", consent: true } })).json()).field).toBe("password");
    expect((await (await c.post("/api/auth/signup", { data: { ...base, class: "Class 5", consent: true } })).json()).field).toBe("class");
    expect((await (await c.post("/api/auth/signup", { data: { ...base, email: "bad", consent: true } })).json()).field).toBe("email");
  });

  test("new sign-up is pending, gets a verification email and cannot start tests", async () => {
    const c = await client();
    const r = await newStudent(c, "fresh1@x.test");
    expect(r.status()).toBe(201);
    const { user } = await r.json();
    expect(user.status).toBe("pending");
    expect(user.emailVerified).toBe(false);
    expect((await newStudent(c, "fresh1@x.test")).status(), "duplicate email").toBe(409);
    expect((await (await c.get("/api/series")).json()).pending).toBe(true);
    expect((await c.post("/api/tests/1/start")).status()).toBe(403);

    const { emails } = await (await c.get("/api/dev/outbox?to=fresh1@x.test")).json();
    const token = emails[0].body.match(/verify\/\?token=([\w-]+)/)[1];
    expect((await c.post("/api/auth/verify", { data: { token } })).status()).toBe(200);
    expect((await c.post("/api/auth/verify", { data: { token } })).status(), "link works once").toBe(400);
    expect((await (await c.get("/api/auth/me")).json()).user.emailVerified).toBe(true);
  });

  test("wrong password is refused and repeated attempts are rate-limited", async () => {
    const c = await client();
    const first = await c.post("/api/auth/login", { data: { email: "pending@local.test", password: "wrong" } });
    expect(first.status()).toBe(401);
    let last;
    for (let i = 0; i < 9; i++) last = await c.post("/api/auth/login", { data: { email: "pending@local.test", password: "wrong-" + i } });
    expect(last.status()).toBe(429);
  });

  test("forgot password: reset link sets a new password and logs out other devices", async () => {
    const other = await client();
    await newStudent(other, "reset1@x.test");
    const c = await client();
    expect((await (await c.post("/api/auth/forgot", { data: { email: "reset1@x.test" } })).json()).ok).toBe(true);
    expect((await (await c.post("/api/auth/forgot", { data: { email: "nobody@x.test" } })).json()).message, "same answer for unknown emails")
      .toMatch(/If an account exists/);
    const { emails } = await (await c.get("/api/dev/outbox?to=reset1@x.test")).json();
    const token = emails.find((e) => /Reset/.test(e.subject)).body.match(/reset\/\?token=([\w-]+)/)[1];
    expect((await c.post("/api/auth/reset", { data: { token, password: "brand-new-pass" } })).status()).toBe(200);
    expect((await (await other.get("/api/auth/me")).json()).user, "old session ended").toBeNull();
    expect((await c.post("/api/auth/login", { data: { email: "reset1@x.test", password: "brand-new-pass" } })).status()).toBe(200);
  });

  test("logout ends the session", async () => {
    const c = await client(STUDENT);
    expect((await (await c.get("/api/auth/me")).json()).user.email).toBe(STUDENT.email);
    await c.post("/api/auth/logout");
    expect((await (await c.get("/api/auth/me")).json()).user).toBeNull();
  });

  test("requests from another website are blocked", async () => {
    const c = await pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: "https://evil.example" } });
    expect((await c.post("/api/auth/login", { data: STUDENT })).status()).toBe(403);
  });

  test("login page in the browser, with a wrong then a right password", async ({ page }) => {
    await page.goto("/login/");
    await page.fill("#li-email", STUDENT.email);
    await page.fill("#li-pw", "nope-nope");
    await page.click("button[type=submit]");
    await expect(page.locator("[data-error]")).toHaveText(/incorrect/);
    await page.fill("#li-pw", STUDENT.password);
    await page.click("button[type=submit]");
    await page.waitForURL("**/account/");
    await expect(page.locator("[data-hero]")).toContainText("Sample Mock Test");
    await expect(page.locator("[data-pending]")).toBeHidden();
    await expect(page.locator("[data-staff-link]")).toBeHidden();
    await page.goto("/");
    await expect(page.locator("[data-login-link]").first()).toHaveText(/My tests/);
  });

  test("sign-up in the browser leads to 'Waiting for approval'", async ({ page }) => {
    await page.goto("/signup/");
    await page.fill("#pf-name", "Browser Student");
    await page.selectOption("#pf-class", "Class 12");
    await page.fill("#pf-parent", "parent@x.test");
    await page.fill("#su-email", "browser1@x.test");
    await page.fill("#su-pw", "browser-pass-1");
    await page.click("button[type=submit]");
    await expect(page.locator("[data-error]")).toContainText(/parent or guardian/);
    await page.check("input[name=consent]");
    await page.click("button[type=submit]");
    await page.waitForURL("**/account/");
    await expect(page.locator("[data-pending]")).toBeVisible();
    await expect(page.locator("[data-verify]")).toBeVisible();
  });

  test("local server only: login page is pre-filled with the sample student", async ({ page }) => {
    await page.goto("/login/");
    await expect(page.locator("#li-email")).toHaveValue("student@local.test");
    await expect(page.locator("[data-dev-accounts]")).toBeVisible();
    await page.click("[data-dev-buttons] button:has-text('Admin')");
    await page.waitForURL("**/account/");
    await expect(page.locator("[data-staff-link]").first()).toBeVisible();
  });

  test("account pages send logged-out visitors to login", async ({ page }) => {
    await page.goto("/account/");
    await page.waitForURL(/\/login\/\?next=%2Faccount%2F/);
  });
});

test.describe("admin", () => {
  test("only admins reach the staff API", async () => {
    expect((await (await client()).get("/api/admin/users")).status()).toBe(401);
    expect((await (await client(STUDENT)).get("/api/admin/users")).status()).toBe(403);
    expect((await (await client(ADMIN)).get("/api/admin/users")).status()).toBe(200);
  });

  test("approve a student and unlock a series", async () => {
    const s = await client();
    const { user } = await (await newStudent(s, "approve1@x.test")).json();
    const a = await client(ADMIN);
    expect((await a.patch(`/api/admin/users/${user.id}`, { data: { status: "approved" } })).status()).toBe(200);
    expect((await (await s.get("/api/series")).json()).series).toEqual([]);
    expect((await s.post("/api/tests/1/start")).status(), "no grant yet").toBe(403);
    expect((await a.post("/api/admin/grants", { data: { userId: user.id, seriesId: 1 } })).status()).toBe(200);
    expect((await (await s.get("/api/series")).json()).series[0].tests[0].status).toBe("open");
    expect((await a.delete("/api/admin/grants", { data: { userId: user.id, seriesId: 1 } })).status()).toBe(200);
    expect((await s.post("/api/tests/1/start")).status(), "grant removed").toBe(403);
  });

  test("blocking logs the student out", async () => {
    const s = await client();
    const { user } = await (await newStudent(s, "block1@x.test")).json();
    const a = await client(ADMIN);
    await a.patch(`/api/admin/users/${user.id}`, { data: { status: "blocked" } });
    expect((await (await s.get("/api/auth/me")).json()).user).toBeNull();
    expect((await s.post("/api/auth/login", { data: { email: "block1@x.test", password: "new-pass-123" } })).status()).toBe(403);
  });

  test("import validates the file and hides new tests until published", async () => {
    const a = await client(ADMIN);
    const bad = await a.post("/api/admin/tests", { data: { seriesId: 1, test: { slug: "x-1", title: "X", duration_min: 10, sections: [{ name: "P" }],
      questions: [{ type: "single", body: "Q", options: ["a", "b"], answer: 7 }] } } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).error).toMatch(/Question 1/);
    const good = await a.post("/api/admin/tests", { data: { seriesId: 1, test: { slug: "import-1", title: "Imported", duration_min: 10, sections: [{ name: "P", subject: "Physics" }],
      questions: [{ type: "single", body: "2+2?", options: ["3", "4"], answer: 1, topic: "Arithmetic" }] } } });
    expect(good.status()).toBe(201);
    const { testId } = await good.json();
    const s = await client(STUDENT);
    const titles = async () => (await (await s.get("/api/series")).json()).series[0].tests.map((t) => t.title);
    expect(await titles()).not.toContain("Imported");
    expect((await s.post(`/api/tests/${testId}/start`)).status()).toBe(404);
    await publish(a, testId);
    expect(await titles()).toContain("Imported");
    expect((await a.post("/api/admin/tests", { data: { seriesId: 1, test: { slug: "import-1", title: "Again", duration_min: 10, sections: [{ name: "P" }],
      questions: [{ type: "single", body: "Q", options: ["a", "b"], answer: 0 }] } } })).status(), "same slug needs replace").toBe(409);
    await a.patch(`/api/admin/tests/${testId}`, { data: { published: false } });
  });
});

test.describe("taking a test", () => {
  test("questions never include answers or solutions before submitting", async () => {
    const { s } = await approvedStudent("leak1@x.test");
    const d = await (await s.post("/api/tests/1/start")).json();
    expect(d.questions.length).toBe(6);
    for (const q of d.questions) {
      expect(q).not.toHaveProperty("answer");
      expect(q).not.toHaveProperty("solution");
      expect(q).not.toHaveProperty("topic");
    }
    expect((await s.get(`/api/attempts/${d.attempt.id}`)).status(), "no result while in progress").toBe(409);
  });

  test("full attempt is scored correctly and answers lock after submitting", async () => {
    const { s } = await approvedStudent("score1@x.test");
    const d = await (await s.post("/api/tests/1/start")).json();
    const ids = d.questions.map((q) => q.id);
    const put = (i, v, r) => s.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: ids[i], v, r } });
    // Sample key: Q1 C(2) · Q2 9 · Q3 B(1) · Q4 A+C [0,2] · Q5 B(1) · Q6 3
    expect((await put(0, 2)).status()).toBe(200);       // +4
    expect((await put(1, "9")).status()).toBe(200);     // +4
    expect((await put(2, 0)).status()).toBe(200);       // −1
    expect((await put(3, [0])).status()).toBe(200);     // −2 (multi, no partial marks in JEE Main)
    expect((await put(4, 1, true)).status()).toBe(200); // +4, marked for review
    expect((await put(5, "abc")).status(), "not a number").toBe(400);
    expect((await put(0, 7)).status(), "option out of range").toBe(400);
    const again = await (await s.post("/api/tests/1/start")).json();
    expect(again.attempt.id, "resumes, not a new attempt").toBe(d.attempt.id);
    expect(again.attempt.answers[ids[4]]).toEqual({ v: 1, r: true });
    const sub = await (await s.post(`/api/attempts/${d.attempt.id}/submit`)).json();
    expect(sub.score).toBe(9);
    expect(sub.maxScore).toBe(24);
    expect((await put(5, "3")).status(), "locked after submit").toBe(409);
    const res = await (await s.get(`/api/attempts/${d.attempt.id}`)).json();
    expect(res.breakdown.correct).toBe(3);
    expect(res.breakdown.byTopic["Physics · Kinematics"].score).toBe(4);
    expect(res.questions[0].answer).toEqual([2]);
    expect(res.questions[0].solution).toBeTruthy();
    expect((await (await s.post("/api/tests/1/start")).json()).done, "one attempt per test").toBe(true);
  });

  test("answers after the deadline are refused and the attempt is auto-submitted", async () => {
    const { s } = await approvedStudent("late1@x.test");
    const d = await (await s.post("/api/tests/1/start")).json();
    await s.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: d.questions[0].id, v: 2 } });
    await s.post("/api/dev/expire", { data: { attemptId: d.attempt.id } });
    expect((await s.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: d.questions[1].id, v: "9" } })).status()).toBe(409);
    const res = await (await s.get(`/api/attempts/${d.attempt.id}`)).json();
    expect(res.attempt.score, "only the answer saved in time counts").toBe(4);
  });

  test("students cannot see or change each other's attempts", async () => {
    const one = (await approvedStudent("peer1@x.test")).s;
    const two = (await approvedStudent("peer2@x.test")).s;
    const d = await (await one.post("/api/tests/1/start")).json();
    expect((await two.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: d.questions[0].id, v: 1 } })).status()).toBe(404);
    expect((await two.post(`/api/attempts/${d.attempt.id}/submit`)).status()).toBe(404);
    await one.post(`/api/attempts/${d.attempt.id}/submit`);
    expect((await two.get(`/api/attempts/${d.attempt.id}`)).status()).toBe(404);
  });

  test("answers stay hidden until released", async () => {
    const { a, s } = await approvedStudent("release1@x.test");
    await a.patch("/api/admin/tests/1", { data: { answersReleased: false } });
    const d = await (await s.post("/api/tests/1/start")).json();
    await s.post(`/api/attempts/${d.attempt.id}/submit`);
    expect((await (await s.get(`/api/attempts/${d.attempt.id}`)).json()).questions).toBeNull();
    await a.patch("/api/admin/tests/1", { data: { answersReleased: true } });
    expect((await (await s.get(`/api/attempts/${d.attempt.id}`)).json()).questions.length).toBe(6);
  });

  test("exam player in the browser: answer, reload, submit, see the result", async ({ page }) => {
    await approvedStudent("ui1@x.test");
    await uiLogin(page, { email: "ui1@x.test", password: "new-pass-123" });
    await expect(page.locator("[data-welcome]")).toBeVisible();
    await page.click("[data-hero-btn]");
    await expect(page.locator("[data-steps] li").first()).toContainText("6 questions for 24 marks");
    await expect(page.locator("[data-begin]")).toBeDisabled();
    await page.check("[data-agree]");
    await page.click("[data-begin]");
    await expect(page.locator("[data-timer]")).toHaveText(/^(19|20):\d\d$/);
    await page.locator(".opt").nth(2).click();
    await expect(page.locator("[data-save-state]")).toHaveText("All answers saved");
    await page.click("[data-next]");
    await page.fill(".q-num", "9");
    await page.click("[data-review]"); // straight away: the typed answer must stay with question 2
    await expect(page.locator("[data-qnum]")).toHaveText("Question 3 of 6");
    await expect(page.locator("[data-save-state]")).toHaveText("All answers saved");
    page.once("dialog", (d) => d.accept()); // the "leave this page?" prompt
    await page.reload();
    await expect(page.locator(".pal-btn.is-answered")).toHaveCount(2);
    await page.click("[data-sections] button:has-text('Chemistry')");
    await expect(page.locator("[data-qnum]")).toHaveText("Question 3 of 6");
    await page.click("[data-submit]");
    const total = page.locator("[data-summary] tr.sum-total td");
    await expect(total.nth(1)).toHaveText("1"); // answered
    await expect(total.nth(4)).toHaveText("1"); // answered and marked for review
    await expect(page.locator("[data-confirm-text]")).toContainText("4 questions have no answer");
    await page.click("[data-confirm-submit]");
    await page.waitForURL("**/result/**");
    await expect(page.locator("[data-score]")).toHaveText("8");
    await expect(page.locator("[data-topics] tbody tr")).toHaveCount(6);
    await expect(page.locator(".tgroup[data-level=weak]")).toHaveAttribute("open", "");
    await expect(page.locator(".katex").first()).toBeVisible();
    await page.click("[data-f=skipped]");
    await expect(page.locator(".rq:visible")).toHaveCount(4);
  });

  test("staff panel: approve a waiting student in the browser", async ({ page }) => {
    await newStudent(await client(), "wait1@x.test");
    await uiLogin(page, ADMIN);
    await page.goto("/staff/");
    await page.check("[data-only-pending]");
    const row = page.locator(".staff-table tr", { hasText: "wait1@x.test" });
    await row.locator("button", { hasText: "Approve" }).click();
    await expect(page.locator(".staff-table tr", { hasText: "wait1@x.test" })).toHaveCount(0);
    await page.uncheck("[data-only-pending]");
    const r2 = page.locator(".staff-table tr", { hasText: "wait1@x.test" });
    await expect(r2.locator(".badge.status-approved")).toHaveText("approved");
    await r2.locator("label.grant input").first().check();
    await expect(r2.locator("label.grant input").first()).toBeChecked();
  });
});

test.describe("student pages", () => {
  test("time spent is saved without touching the answer", async () => {
    const { s } = await approvedStudent("time1@x.test");
    const d = await (await s.post("/api/tests/1/start")).json();
    const q = d.questions[0].id, url = `/api/attempts/${d.attempt.id}/answer`;
    expect((await s.put(url, { data: { questionId: q, v: 2, r: false, t: 30 } })).status()).toBe(200);
    expect((await s.put(url, { data: { questionId: q, t: 45 } })).status()).toBe(200);
    const again = await (await s.post("/api/tests/1/start")).json();
    expect(again.attempt.answers[q].v).toBe(2);
    expect(again.attempt.times[q]).toBe(45);
    expect((await s.put(url, { data: { questionId: q, t: 999999 } })).status()).toBe(200);
    expect((await (await s.post("/api/tests/1/start")).json()).attempt.times[q]).toBe(20 * 60);
  });

  test("analysis lists submitted tests and hides the batch average below 3 students", async () => {
    const { s } = await approvedStudent("an1@x.test");
    expect((await (await s.get("/api/analysis")).json()).attempts).toEqual([]);
    const d = await (await s.post("/api/tests/1/start")).json();
    await s.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: d.questions[0].id, v: 2, r: false, t: 12 } });
    await s.post(`/api/attempts/${d.attempt.id}/submit`);
    const a = (await (await s.get("/api/analysis")).json()).attempts;
    expect(a.length).toBe(1);
    expect(a[0].score).toBe(4);
    expect(a[0].timeBySubject.Physics).toBe(12);
    expect(Object.keys(a[0].byTopic).length).toBe(6);
    expect(a[0]).toHaveProperty("batchAvg");
  });

  test("welcome is shown once", async () => {
    const { s } = await approvedStudent("wel1@x.test");
    expect((await (await s.get("/api/auth/me")).json()).user.welcomed).toBe(false);
    await s.post("/api/auth/welcome");
    expect((await (await s.get("/api/auth/me")).json()).user.welcomed).toBe(true);
  });

  test("change password checks the current one and logs out other devices", async () => {
    const { s } = await approvedStudent("pw1@x.test");
    const other = await client({ email: "pw1@x.test", password: "new-pass-123" });
    const wrong = await s.post("/api/auth/password", { data: { current: "nope-nope-1", password: "brand-new-1" } });
    expect(wrong.status()).toBe(400);
    expect((await wrong.json()).field).toBe("current");
    expect((await s.post("/api/auth/password", { data: { current: "new-pass-123", password: "brand-new-1" } })).status()).toBe(200);
    expect((await (await s.get("/api/auth/me")).json()).user.email).toBe("pw1@x.test");
    expect((await (await other.get("/api/auth/me")).json()).user).toBeNull();
    expect((await (await client()).post("/api/auth/login", { data: { email: "pw1@x.test", password: "brand-new-1" } })).status()).toBe(200);
  });

  test("tests page filters and searches; chapter switch appears only with a chapter test", async ({ page }) => {
    await approvedStudent("tp1@x.test");
    await uiLogin(page, { email: "tp1@x.test", password: "new-pass-123" });
    await page.goto("/account/tests/");
    await expect(page.locator(".test-card")).toHaveCount(1);
    await expect(page.locator("[data-kind-tabs]")).toBeHidden();
    await page.click("[data-filter=done]");
    await expect(page.locator(".test-card")).toHaveCount(0);
    await page.click("[data-filter=all]");
    await page.fill("[data-search]", "no such test");
    await expect(page.locator("[data-none]")).toBeVisible();

    const a = await client(ADMIN);
    const r = await a.post("/api/admin/tests", { data: { seriesId: 1, test: { slug: "chapter-1", title: "Kinematics chapter test", kind: "chapter", duration_min: 10,
      sections: [{ name: "Physics", subject: "Physics" }], questions: [{ type: "single", body: "Q", options: ["a", "b"], answer: 0, topic: "Kinematics" }] } } });
    const { testId } = await r.json();
    await publish(a, testId);
    await page.reload();
    await expect(page.locator("[data-kind-tabs]")).toBeVisible();
    await expect(page.locator(".test-card")).toHaveCount(1);
    await page.click("[data-kind=chapter]");
    await expect(page.locator(".test-card")).toContainText("Kinematics chapter test");
    await a.delete(`/api/admin/tests/${testId}`);
  });

  test("analysis, profile and phone navigation in the browser", async ({ page }) => {
    const { s } = await approvedStudent("ui2@x.test");
    const d = await (await s.post("/api/tests/1/start")).json();
    await s.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: d.questions[0].id, v: 1, r: false } });
    await s.post(`/api/attempts/${d.attempt.id}/submit`);
    await uiLogin(page, { email: "ui2@x.test", password: "new-pass-123" });
    await expect(page.locator("[data-progress]")).toBeVisible();
    await expect(page.locator("[data-welcome]")).toBeHidden();
    await page.click(".shell-nav a:has-text('Analysis')");
    await expect(page.locator("[data-kpis] .kpi")).toHaveCount(4);
    await expect(page.locator("[data-takeaways] li").first()).toContainText("Kinematics");
    await expect(page.locator("[data-gain] li").first()).toContainText("Kinematics");
    await expect(page.locator("[data-trend-card]")).toBeHidden(); // needs two tests
    await expect(page.locator("[data-subjects] .subj-card")).toHaveCount(3);
    await expect(page.locator("[data-topic-subjects] button")).toHaveCount(3);
    await expect(page.locator("[data-types] li")).toHaveCount(3);
    await expect(page.locator("[data-history] tbody tr")).toHaveCount(1);
    await page.click(".shell-nav a:has-text('Profile')");
    await page.fill("#pr-name", "Renamed Student");
    await page.click("[data-details] button[type=submit]");
    await expect(page.locator("[data-details] [data-ok]")).toBeVisible();
    await expect(page.locator("[data-me-name]")).toHaveText("Renamed Student");
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator(".shell-tabs")).toBeVisible();
    await expect(page.locator(".shell-side")).toBeHidden();
    await page.click(".shell-tabs a:has-text('Tests')");
    await page.waitForURL("**/account/tests/");
  });

  test("a student with two exams switches between them", async ({ page }) => {
    const { a, user } = await approvedStudent("multi1@x.test");
    const sr = await a.post("/api/admin/series", { data: { slug: "neet-x", title: "NEET sample series", exam: "NEET" } });
    expect(sr.status()).toBe(201);
    const seriesId = (await sr.json()).series?.id ?? (await (await a.get("/api/admin/series")).json()).series.find((x) => x.slug === "neet-x").id;
    const t = await a.post("/api/admin/tests", { data: { seriesId, test: { slug: "neet-1", title: "NEET sample mock", duration_min: 10,
      sections: [{ name: "Biology", subject: "Biology" }], questions: [{ type: "single", body: "Q", options: ["a", "b"], answer: 0, topic: "Genetics" }] } } });
    await publish(a, (await t.json()).testId);
    await a.post("/api/admin/grants", { data: { userId: user.id, seriesId } });
    await uiLogin(page, { email: "multi1@x.test", password: "new-pass-123" });
    await page.goto("/account/tests/");
    const sw = page.locator(".shell-side [data-exam-select]");
    await expect(sw).toBeVisible();
    await expect(page.locator(".test-card")).toContainText("Sample Mock Test");
    await sw.selectOption("NEET");
    await expect(page.locator(".test-card")).toHaveCount(1);
    await expect(page.locator(".test-card")).toContainText("NEET sample mock");
    await expect(page.locator("[data-sub]")).toContainText("NEET");
  });
});

test.describe("question bank", () => {
  const row = (n, o) => ({ __row: n + 1, Exam: "JEE Main", Class: "11", Subject: "Physics", Chapter: "Bank Chapter", Topic: "Bank topic", Difficulty: 2,
    Type: "Single", Question: `[SAMPLE] Bank API question ${n}`, "Option A": "a", "Option B": "b", "Option C": "c", "Option D": "d", Answer: "B", Solution: "because", ...o });

  test("sheet rows: problems listed by row, dry run saves nothing, Q ID re-upload updates", async () => {
    const a = await client(ADMIN);
    expect((await (await client(STUDENT)).post("/api/admin/bank/import", { data: { rows: [row(1)] } })).status()).toBe(403);
    const bad = await a.post("/api/admin/bank/import", { data: { rows: [row(1, { Answer: "E" }), row(2, { Difficulty: 9 })] } });
    expect(bad.status()).toBe(400);
    const errs = (await bad.json()).errors;
    expect(errs).toEqual(expect.arrayContaining([expect.objectContaining({ row: 2, column: "Answer" }), expect.objectContaining({ row: 3, column: "Difficulty" })]));
    const rows = [row(1, { "Q ID": "SAMPLE-API-1" }), row(2, { Difficulty: 4, Type: "Numerical", "Option A": "", "Option B": "", "Option C": "", "Option D": "", Answer: "2.5", Tolerance: 0.1 }), row(3, { Subject: "Chemistry", Difficulty: 5 })];
    const dry = await (await a.post("/api/admin/bank/import", { data: { rows, dryRun: true } })).json();
    expect(dry.summary).toMatchObject({ total: 3, added: 3, updates: 0 });
    const count = async () => (await (await a.get("/api/admin/bank?chapter=Bank%20Chapter")).json()).total;
    expect(await count(), "dry run saves nothing").toBe(0);
    const saved = await a.post("/api/admin/bank/import", { data: { rows } });
    expect(saved.status()).toBe(201);
    expect(await count()).toBe(3);
    const again = await (await a.post("/api/admin/bank/import", { data: { rows: [row(1, { "Q ID": "SAMPLE-API-1", Question: "[SAMPLE] Bank API question 1 (edited)" })], dryRun: true } })).json();
    expect(again.summary.updates, "same Q ID updates").toBe(1);
    const list = await (await a.get("/api/admin/bank?chapter=Bank%20Chapter&difficulty=4")).json();
    expect(list.total).toBe(1);
    expect(list.questions[0].answer).toEqual({ value: 2.5, tol: 0.1 });
  });

  test("build a test from the bank: picks by difficulty, student never sees answers or source", async () => {
    const a = await client(ADMIN);
    const rows = [1, 2, 3, 4].map((n) => row(n, { Chapter: "Build Chapter", Question: `[SAMPLE] Build question ${n}`, Difficulty: n <= 2 ? 1 : 5, Source: "Secret source" }));
    await a.post("/api/admin/bank/import", { data: { rows } });
    const pick = await (await a.post("/api/admin/bank/pick", { data: { seriesId: 1, exam: "JEE_MAIN", chapters: ["Build Chapter"], counts: { 1: 2, 5: 3 } } })).json();
    expect(pick.ids.length).toBe(4);
    expect(pick.short).toEqual([{ difficulty: 5, wanted: 3, found: 2 }]);
    expect((await a.post("/api/admin/bank/build", { data: { seriesId: 1, title: "Bank built test", duration_min: 10, kind: "chapter", ids: pick.ids } })).status()).toBe(201);
    const t = (await (await a.get("/api/admin/series")).json()).series[0].tests.find((x) => x.title === "Bank built test");
    expect(t.published, "hidden until published").toBeFalsy();
    await publish(a, t.id);
    const { s } = await approvedStudent("bank1@x.test");
    const d = await (await s.post(`/api/tests/${t.id}/start`)).json();
    expect(d.questions.length).toBe(4);
    const text = JSON.stringify(d);
    expect(text).not.toContain("Secret source");
    for (const q of d.questions) { expect(q).not.toHaveProperty("answer"); expect(q).not.toHaveProperty("solution"); expect(q).not.toHaveProperty("difficulty"); }
    await s.post(`/api/attempts/${d.attempt.id}/submit`);
    const res = await (await s.get(`/api/attempts/${d.attempt.id}`)).json();
    expect(Object.keys(res.breakdown.byDifficulty).sort()).toEqual(["1", "5"]);
    expect(res.breakdown.byDifficulty["1"].total).toBe(2);
    const an = await (await s.get("/api/analysis")).json();
    const mine = an.attempts.find((x) => x.testId === t.id);
    expect(mine.byDifficulty["5"]).toMatchObject({ total: 2, skipped: 2, lost: 8 });
    const again = await (await a.post("/api/admin/bank/pick", { data: { seriesId: 1, exam: "JEE_MAIN", chapters: ["Build Chapter"], counts: { 1: 1 } } })).json();
    expect(again.ids.length, "used questions are still allowed when nothing else is left").toBe(1);
    await a.patch(`/api/admin/tests/${t.id}`, { data: { published: false } });
  });

  test("staff panel: upload a sheet, see the problems, then save and create the test", async ({ page }) => {
    await uiLogin(page, ADMIN);
    await page.goto("/staff/");
    await page.click("[data-tab=bank]");
    await page.setInputFiles("[data-bank-upload] input[type=file]", "tests/fixtures/sample-questions-errors.xlsx");
    await page.click("[data-bank-check]");
    await expect(page.locator(".bank-bad")).toContainText("2 things to fix");
    await expect(page.locator(".bank-errors tbody tr").first()).toContainText("Answer");
    await page.setInputFiles("[data-bank-upload] input[type=file]", "tests/fixtures/sample-questions.xlsx");
    await expect(page.locator("[data-bank-series-field]")).toBeVisible();
    await page.click("[data-bank-check]");
    await expect(page.locator(".bank-good")).toContainText("All 5 questions look right");
    await expect(page.locator("[data-bank-check]")).toHaveText("Save 5 questions and create the test");
    await page.click("[data-bank-check]");
    await expect(page.locator(".bank-good")).toContainText("Saved 5 questions");
    await expect(page.locator("[data-bank-table] tbody tr", { hasText: "Sequences and Series" })).toHaveCount(1);
    await expect(page.locator(".series-card td", { hasText: "Sample bank test" })).toHaveCount(1);
  });
});

test.describe("quality gates", () => {
  // Two single-correct questions. The key for Q1 is deliberately wrong (B); the right answer is C.
  const quiz = (slug) => ({ slug, title: "Key check " + slug, duration_min: 10, sections: [{ name: "Physics", subject: "Physics" }],
    questions: [
      { type: "single", body: "Q1: pick C", options: ["a", "b", "c", "d"], answer: 1, topic: "Friction" },
      { type: "single", body: "Q2: pick A", options: ["a", "b", "c", "d"], answer: 0, topic: "Friction" },
    ] });
  async function takeQuiz(s, testId, picks) {
    const d = await (await s.post(`/api/tests/${testId}/start`)).json();
    for (let i = 0; i < picks.length; i++) await s.put(`/api/attempts/${d.attempt.id}/answer`, { data: { questionId: d.questions[i].id, v: picks[i] } });
    await s.post(`/api/attempts/${d.attempt.id}/submit`);
    return { attemptId: d.attempt.id, qids: d.questions.map((q) => q.id) };
  }

  test("a test becomes visible only after the release checklist is complete; re-importing resets it", async () => {
    const a = await client(ADMIN);
    const { testId } = await (await a.post("/api/admin/tests", { data: { seriesId: 1, test: quiz("gate-1") } })).json();
    const r1 = await a.patch(`/api/admin/tests/${testId}`, { data: { published: true } });
    expect(r1.status()).toBe(409);
    expect((await r1.json()).missing).toHaveLength(7);
    const r2 = await a.patch(`/api/admin/tests/${testId}`, { data: { checklist: { ...CHECKED, graded: null, by: "" }, published: true } });
    expect(r2.status()).toBe(409);
    expect((await r2.json()).missing).toHaveLength(2);
    const series = async () => (await (await a.get("/api/admin/series")).json()).series[0].tests.find((t) => t.id === testId);
    expect((await series()).missing, "partial ticks are saved").toBe(2);
    await publish(a, testId);
    expect((await series()).published).toBe(1);
    await a.post("/api/admin/tests", { data: { seriesId: 1, replace: true, test: quiz("gate-1") } });
    const after = await series();
    expect([after.published, after.missing], "a replaced paper must be checked again").toEqual([0, 7]);
  });

  test("students report a question; fixing the key re-marks everyone and tells them what changed", async () => {
    const a = await client(ADMIN);
    const { testId } = await (await a.post("/api/admin/tests", { data: { seriesId: 1, test: quiz("key-1") } })).json();
    await publish(a, testId);
    const one = await approvedStudent("keyfix1@x.test"), two = await approvedStudent("keyfix2@x.test");
    const t1 = await takeQuiz(one.s, testId, [2, 0]);   // right answer C, but the key says B → 4 − 1 = 3
    const t2 = await takeQuiz(two.s, testId, [1, 0]);   // chose B → 8 for now
    const score = async (s, id) => (await (await s.get(`/api/attempts/${id}`)).json()).attempt.score;
    expect([await score(one.s, t1.attemptId), await score(two.s, t2.attemptId)]).toEqual([3, 8]);

    const q1 = t1.qids[0];
    expect((await one.s.post(`/api/questions/${q1}/report`, { data: { kind: "nope" } })).status()).toBe(400);
    expect((await one.s.post(`/api/questions/${q1}/report`, { data: { kind: "key", message: "C is right" } })).status()).toBe(201);
    const outsider = await client(STUDENT);
    expect((await outsider.post(`/api/questions/${q1}/report`, { data: { kind: "key" } })).status(), "only students who took the test").toBe(403);
    const queue = (await (await a.get("/api/admin/reports")).json()).reports.filter((r) => r.test_id === testId);
    expect(queue.map((r) => [r.number, r.kind, r.keyText])).toEqual([[1, "key", "B"]]);

    const stats = await (await a.get(`/api/admin/tests/${testId}/stats`)).json();
    expect(stats.n).toBe(2);
    expect(stats.items[0]).toMatchObject({ number: 1, pctCorrect: 50, picks: [0, 1, 1, 0], openReports: 1, flags: [] });

    expect((await a.patch(`/api/admin/questions/${q1}`, { data: { answer: [2] } })).status(), "reason required").toBe(400);
    const fix = await a.patch(`/api/admin/questions/${q1}`, { data: { answer: [2], reason: "The worked solution gives C." } });
    expect(fix.status()).toBe(200);
    expect(await fix.json()).toMatchObject({ rescored: 2, left: 0 });
    expect([await score(one.s, t1.attemptId), await score(two.s, t2.attemptId)]).toEqual([8, 3]);

    const res = await (await one.s.get(`/api/attempts/${t1.attemptId}`)).json();
    expect(res.keyChanges[0]).toMatchObject({ number: 1, text: "Answer changed from B to C." });
    expect(res.reports[0]).toMatchObject({ status: "fixed", reply: "The worked solution gives C." });
    expect((await one.s.post(`/api/questions/${q1}/report`, { data: { kind: "key" } })).status(), "answered reports stay closed").toBe(409);

    // With answers hidden, the notice says only that the question was re-marked.
    await a.patch(`/api/admin/tests/${testId}`, { data: { answersReleased: false } });
    const hidden = await (await two.s.get(`/api/attempts/${t2.attemptId}`)).json();
    expect(hidden.keyChanges[0].text).toBe("Re-marked after a correction.");
    expect(JSON.stringify(hidden)).not.toContain("worked solution");
    await a.patch(`/api/admin/tests/${testId}`, { data: { answersReleased: true } });

    // Dropping Q2 gives everyone its marks; the analysis page agrees.
    await a.patch(`/api/admin/questions/${t1.qids[1]}`, { data: { answer: [0], bonus: true, reason: "Question printed wrongly." } });
    expect(await score(two.s, t2.attemptId)).toBe(3);
    const an = (await (await two.s.get("/api/analysis")).json()).attempts.find((x) => x.testId === testId);
    expect(an.score).toBe(3);

    // A second report on another question, answered "the key is right".
    await two.s.post(`/api/questions/${t1.qids[0]}/report`, { data: { kind: "question", message: "unclear" } });
    expect((await a.post("/api/admin/reports", { data: { questionId: t1.qids[0], status: "no_change", reply: "x" } })).status(), "reply needed").toBe(400);
    expect(await (await a.post("/api/admin/reports", { data: { questionId: t1.qids[0], status: "no_change", reply: "The wording is standard." } })).json()).toMatchObject({ answered: 1 });
    const r2 = (await (await two.s.get(`/api/attempts/${t2.attemptId}`)).json()).reports[0];
    expect(r2).toMatchObject({ status: "no_change", reply: "The wording is standard." });
  });

  test("staff panel: checklist dialog publishes; key fix from the question analysis; student sees the notice", async ({ page }) => {
    const a = await client(ADMIN);
    const { testId } = await (await a.post("/api/admin/tests", { data: { seriesId: 1, test: quiz("key-ui") } })).json();
    await uiLogin(page, ADMIN);
    await page.goto("/staff/");
    await page.click("[data-tab=tests]");
    const row = page.locator(".series-card tr", { hasText: "Key check key-ui" });
    await expect(row.locator(".check-btn")).toHaveText("Checklist: 0 of 7 done");
    await row.locator(".switch input").first().click();
    const dlg = page.locator("[data-check-dialog]");
    await expect(dlg).toBeVisible();
    await expect(row.locator(".switch input").first(), "not visible until checked").not.toBeChecked();
    for (const box of await dlg.locator("[data-check-items] input").all()) await box.check();
    await dlg.locator("select[name=target]").selectOption("3");
    await dlg.locator("[data-check-publish]").click();
    await expect(dlg.locator("[data-error]")).toContainText("Still needed");
    await dlg.locator("select[name=graded]").selectOption("4");
    await dlg.locator("input[name=by]").fill("UI teacher");
    await dlg.locator("[data-check-publish]").click();
    await expect(dlg).toBeHidden();
    await expect(row.locator(".check-btn")).toHaveText("Checked, signed off by UI teacher");
    await expect(row.locator(".switch input").first()).toBeChecked();

    const st = await approvedStudent("keyui@x.test");
    const t = await takeQuiz(st.s, testId, [2, 0]);
    await page.click("[data-tab=results]");
    await page.selectOption("[data-result-test]", String(testId));
    const q1 = page.locator("[data-stats-table] tbody tr").first();
    await expect(q1).toContainText("Q1");
    await q1.locator("button", { hasText: "Fix key" }).click();
    const kd = page.locator("[data-key-dialog]");
    await expect(kd.locator("[data-key-impact]")).toContainText("1 submitted attempt will be re-marked");
    await kd.locator(".key-opt input").nth(1).uncheck();
    await kd.locator(".key-opt input").nth(2).check();
    await kd.locator("textarea[name=reason]").fill("C is right.");
    await kd.locator("button[type=submit]").click();
    await expect(kd).toBeHidden();
    await expect(page.locator("[data-alert]")).toContainText("1 attempt re-marked");
    await expect(q1).toContainText("Key corrected");

    const sp = await page.context().browser().newPage({ baseURL: BASE });
    await uiLogin(sp, { email: "keyui@x.test", password: "new-pass-123" });
    await sp.goto(`/result/?attempt=${t.attemptId}`);
    await expect(sp.locator("[data-key-notice]")).toContainText("Q1: Answer changed from B to C.");
    await expect(sp.locator("[data-score]")).toHaveText("8");
    await sp.locator(".rq").nth(1).locator(".rq-report button").click();
    await sp.locator("[data-report-dialog] input[value=options]").check();
    await sp.locator("[data-report-dialog] button[type=submit]").click();
    await expect(sp.locator(".rq").nth(1).locator(".report-state")).toContainText("You reported this");
    await sp.close();
  });
});
