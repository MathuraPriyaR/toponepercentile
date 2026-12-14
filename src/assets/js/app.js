// TOP Test Series: login, sign-up, My tests, the exam player, results and the staff panel.
// Plain JavaScript; every page is a static Eleventy page that talks to /api.
(function () {
  "use strict";

  // ---------- helpers ----------
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", credentials: "same-origin", headers: {} };
    if (opts.body instanceof FormData) init.body = opts.body;
    else if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers["Content-Type"] = "application/json"; }
    return fetch(path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var e = new Error(data.error || "Something went wrong. Please try again."); e.status = r.status; e.data = data; throw e; }
        return data;
      });
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
    (children || []).forEach(function (c) { if (c !== null && c !== undefined) n.append(c.nodeType ? c : String(c)); });
    return n;
  }
  function show(node, on) { if (node) node.hidden = !on; }
  function param(name) { return new URLSearchParams(location.search).get(name); }
  function fmtDate(sec) {
    return sec ? new Date(sec * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
  }
  function setError(form, err) {
    var box = $("[data-error]", form);
    $$("[aria-invalid]", form).forEach(function (i) { i.removeAttribute("aria-invalid"); });
    if (!err) { show(box, false); return; }
    box.textContent = err.message; show(box, true);
    var field = err.data && err.data.field && form.elements[err.data.field];
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
  }
  function busy(form, on) {
    var b = $("button[type=submit]", form);
    if (b) { b.disabled = on; b.classList.toggle("is-busy", on); }
  }
  function formData(form) {
    var d = {};
    $$("input, select, textarea", form).forEach(function (i) {
      if (!i.name || i.type === "file") return;
      d[i.name] = i.type === "checkbox" ? i.checked : i.value;
    });
    return d;
  }
  function onSubmit(form, fn) {
    form.addEventListener("submit", function (e) {
      e.preventDefault(); setError(form, null); busy(form, true);
      Promise.resolve().then(fn).catch(function (err) { setError(form, err); }).then(function () { busy(form, false); });
    });
  }
  function safeNext() {
    var n = param("next");
    return n && /^\/[a-z0-9/_?=&-]*$/i.test(n) && n.indexOf("//") === -1 ? n : "/account/";
  }
  function toLogin() { location.replace("/login/?next=" + encodeURIComponent(location.pathname + location.search)); }
  // "Report a problem" with a question (exam player and result page share one dialog).
  var REPORT_KIND = { key: "Answer key", question: "Question", options: "Options", image: "Picture or formula", other: "Something else" };
  function reportQuestion(root, qid, label, done) {
    var d = $("[data-report-dialog]", root);
    var f = $("[data-report-form]", d);
    f.reset(); setError(f, null);
    $("[data-report-q]", d).textContent = label;
    f.onsubmit = function (e) {
      e.preventDefault();
      var k = $("input[name=kind]:checked", f);
      if (!k) { setError(f, { message: "Choose what is wrong." }); return; }
      setError(f, null); busy(f, true);
      api("/api/questions/" + qid + "/report", { method: "POST", body: { kind: k.value, message: f.elements.message.value } })
        .then(function () { d.close(); if (done) done(k.value); })
        .catch(function (err) { setError(f, err); })
        .then(function () { busy(f, false); });
    };
    $("[data-report-cancel]", d).onclick = function () { d.close(); };
    d.showModal();
  }
  function renderMath(node) {
    if (window.renderMathInElement) {
      window.renderMathInElement(node, {
        delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false }],
        throwOnError: false,
      });
    }
  }
  function googleButton() {
    api("/api/auth/config").then(function (c) { $$("[data-google]").forEach(function (g) { show(g, c.google); }); }).catch(function () {});
  }
  var ERRORS = {
    google_failed: "Google sign-in did not complete. Please try again.",
    google_unavailable: "Google sign-in is not set up yet. Please use email and password.",
    blocked: "This account has been blocked. Please contact TOP.",
  };

  var root = $("[data-app]");
  if (!root) return;
  var page = root.getAttribute("data-app");

  // ---------- login ----------
  if (page === "login") {
    googleButton();
    // Local development server only: fill in the sample student, with one-click buttons for the other sample accounts.
    api("/api/auth/config").then(function (c) {
      if (!c.sampleAccounts || !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
      var f = $("[data-form]", root), box = $("[data-dev-buttons]", root);
      var fill = function (a) { f.elements.email.value = a.email; f.elements.password.value = a.password; };
      if (!f.elements.email.value) fill(c.sampleAccounts[0]);
      c.sampleAccounts.forEach(function (a) {
        box.append(el("button", { type: "button", class: "btn btn-outline btn-sm", text: a.label, onclick: function () { fill(a); f.requestSubmit(); } }));
      });
      show($("[data-dev-accounts]", root), true);
    }).catch(function () {});
    var alertBox = $("[data-alert]", root);
    if (ERRORS[param("error")]) { alertBox.textContent = ERRORS[param("error")]; show(alertBox, true); }
    api("/api/auth/me").then(function (d) { if (d.user) location.replace(safeNext()); });
    var lf = $("[data-form]", root);
    onSubmit(lf, function () {
      return api("/api/auth/login", { method: "POST", body: formData(lf) }).then(function () { location.assign(safeNext()); });
    });
  }

  // ---------- sign-up ----------
  if (page === "signup") {
    googleButton();
    var sf = $("[data-form]", root);
    onSubmit(sf, function () {
      return api("/api/auth/signup", { method: "POST", body: formData(sf) }).then(function () { location.assign("/account/"); });
    });
  }

  // ---------- forgot / reset / verify ----------
  if (page === "forgot") {
    var ff = $("[data-form]", root);
    onSubmit(ff, function () {
      return api("/api/auth/forgot", { method: "POST", body: formData(ff) }).then(function (d) {
        var a = $("[data-alert]", root); a.textContent = d.message; show(a, true); ff.hidden = true;
      });
    });
  }
  if (page === "reset") {
    var rf = $("[data-form]", root);
    onSubmit(rf, function () {
      var body = formData(rf); body.token = param("token");
      return api("/api/auth/reset", { method: "POST", body: body }).then(function () { location.assign("/account/"); });
    });
  }
  if (page === "verify") {
    var va = $("[data-alert]", root);
    api("/api/auth/verify", { method: "POST", body: { token: param("token") } })
      .then(function () { $("h1", root).textContent = "Email confirmed"; va.textContent = "Thank you. Your email address is confirmed."; })
      .catch(function (e) { $("h1", root).textContent = "Could not confirm your email"; va.textContent = e.message; })
      .then(function () { show(va, true); });
  }

  // ---------- student area: shared sidebar, Home, Tests, Analysis, Profile ----------
  var pct = function (a, b) { return b ? Math.round((a / b) * 100) : 0; };
  var firstName = function (u) { return (u.name || "there").split(" ")[0]; };
  var fmtSecs = function (s) {
    s = Math.round(s || 0);
    if (s < 60) return s + "s";
    var m = Math.floor(s / 60), r = s % 60;
    return m < 60 ? m + "m" + (r ? " " + r + "s" : "") : Math.floor(m / 60) + "h " + (m % 60) + "m";
  };
  // One colour per subject, used across Home, Analysis and results.
  var subjClass = function (name) {
    var n = String(name || "").toLowerCase();
    if (/phys/.test(n)) return "subj subj-phy";
    if (/chem/.test(n)) return "subj subj-chem";
    if (/math/.test(n)) return "subj subj-math";
    if (/bio|bot|zoo/.test(n)) return "subj subj-bio";
    return "subj";
  };
  var pager = function (box, total, per, page, go) {
    box.innerHTML = "";
    var pages = Math.ceil(total / per);
    if (pages <= 1) { box.hidden = true; return; }
    box.hidden = false;
    var from = (page - 1) * per + 1, to = Math.min(total, page * per);
    var btn = function (label, target, opts) {
      opts = opts || {};
      return el("button", { type: "button", class: "pg-btn" + (opts.on ? " is-on" : ""), text: label, disabled: opts.off ? "" : null,
        "aria-label": opts.aria || "Page " + target, "aria-current": opts.on ? "page" : null, onclick: function () { go(target); } });
    };
    var nums = [];
    for (var i = 1; i <= pages; i++) {
      if (pages > 7 && i !== 1 && i !== pages && Math.abs(i - page) > 1) { if (nums[nums.length - 1] !== "…") nums.push("…"); continue; }
      nums.push(i);
    }
    box.append(
      el("span", { class: "pg-info", text: "Showing " + from + "–" + to + " of " + total }),
      el("span", { class: "pg-btns" }, [btn("‹", page - 1, { off: page === 1, aria: "Previous page" })]
        .concat(nums.map(function (n) { return n === "…" ? el("span", { class: "pg-gap", text: "…" }) : btn(String(n), n, { on: n === page }); }))
        .concat([btn("›", page + 1, { off: page === pages, aria: "Next page" })]))
    );
  };
  var level = function (p) { return p >= 75 ? "strong" : p >= 50 ? "mid" : "weak"; };
  var bar = function (p) { return el("span", { class: "bar" }, [el("span", {}, [el("span", { style: "width:" + Math.min(100, Math.max(0, p)) + "%" })]), el("em", { text: p + "%" })]); };
  var tile = function (value, label, sub) {
    return el("div", { class: "tile" }, [el("strong", { text: value }), el("span", { text: label }), sub ? el("small", { text: sub }) : null]);
  };
  // Topics across attempts, ordered by marks lost (wrong + left out).
  var gains = function (attempts) {
    var map = {};
    attempts.forEach(function (a) {
      Object.keys(a.byTopic).forEach(function (k) {
        var t = a.byTopic[k], m = map[k] || (map[k] = { name: k, score: 0, max: 0, wrong: 0, skipped: 0, correct: 0, total: 0 });
        m.score += t.score; m.max += t.max; m.wrong += t.wrong + (t.partial || 0); m.skipped += t.skipped; m.correct += t.correct; m.total += t.total;
      });
    });
    return Object.keys(map).map(function (k) { var m = map[k]; m.lost = Math.round((m.max - m.score) * 100) / 100; m.pct = pct(m.score, m.max); return m; })
      .sort(function (x, y) { return y.lost - x.lost || x.pct - y.pct; });
  };
  var gainItems = function (list, n) {
    var items = list.filter(function (g) { return g.lost > 0; }).slice(0, n);
    if (!items.length) return [el("li", { class: "gain-none", text: "No marks lost so far. Excellent work." })];
    return items.map(function (g) {
      var parts = g.name.split(" · ");
      var why = [];
      if (g.wrong) why.push(g.wrong + " wrong");
      if (g.skipped) why.push(g.skipped + " left out");
      return el("li", {}, [
        el("span", { class: "gain-topic" }, [el("strong", { text: parts[1] || parts[0] }), parts[1] ? el("small", { class: subjClass(parts[0]), text: parts[0] }) : null]),
        el("span", { class: "gain-why", text: why.join(", ") }),
        el("span", { class: "gain-lost", text: "−" + g.lost + " marks" }),
      ]);
    });
  };
  var allTests = function (data) {
    var out = [];
    (data.series || []).forEach(function (s) { s.tests.forEach(function (t) { t.seriesTitle = s.title; t.seriesId = s.id; out.push(t); }); });
    return out;
  };

  var shellMe = null, shellData = null;
  var EXAM_LABEL = { JEE_MAIN: "JEE Main", JEE_ADV: "JEE Advanced", NEET: "NEET", BOARDS: "Boards", OLYMPIAD: "Olympiad", OTHER: "Other" };
  var forExam = function (list, exam) { return list.filter(function (a) { return !exam || a.exam === exam; }); };
  if ($("[data-shell]")) {
    shellMe = api("/api/auth/me").then(function (d) {
      var u = d.user;
      if (!u) { toLogin(); return new Promise(function () {}); }
      var init = (u.name || u.email || "?").trim().charAt(0).toUpperCase();
      $$("[data-me-initial]").forEach(function (n) { n.textContent = init; });
      $("[data-me-name]").textContent = u.name || u.email;
      $("[data-me-sub]").textContent = u.role === "admin" ? "Admin" : (u.class || "");
      show($("[data-me]"), true);
      show($("[data-staff-link]"), u.role === "admin");
      // Every page except Home needs a finished profile.
      if (!u.profileComplete && u.role !== "admin" && page !== "home") { location.replace("/account/"); return new Promise(function () {}); }
      return u;
    });
    // Which exam the student is looking at (JEE Main, NEET, ...). Remembered on this device.
    shellData = shellMe.then(function (u) {
      if (u.role !== "admin" && (u.status !== "approved" || !u.profileComplete)) return { user: u, series: [], exams: [], exam: null };
      return api("/api/series").then(function (d) {
        var exams = [];
        d.series.forEach(function (x) { if (exams.indexOf(x.exam) === -1) exams.push(x.exam); });
        var saved = null; try { saved = localStorage.getItem("top-exam"); } catch (_) {}
        var exam = exams.indexOf(saved) !== -1 ? saved : (exams[0] || null);
        if (exams.length > 1) {
          $$("[data-exam-select]").forEach(function (sel) {
            exams.forEach(function (e) { sel.append(el("option", { value: e, text: EXAM_LABEL[e] || e, selected: e === exam })); });
            sel.addEventListener("change", function () { try { localStorage.setItem("top-exam", sel.value); } catch (_) {} location.reload(); });
          });
          $$("[data-exam-switch]").forEach(function (n) { show(n, true); });
        }
        return { user: u, exams: exams, exam: exam, series: d.series.filter(function (x) { return x.exam === exam; }) };
      });
    });
    $$("[data-logout]").forEach(function (b) {
      b.addEventListener("click", function () { api("/api/auth/logout", { method: "POST" }).then(function () { location.assign("/login/"); }); });
    });
  }

  if (page === "home") {
    var hLoading = $("[data-loading]", root);
    $("[data-resend]", root).addEventListener("click", function (e) {
      api("/api/auth/me", { method: "POST" }).then(function () { e.target.textContent = "Sent. Check your inbox."; e.target.disabled = true; });
    });
    var hr = new Date().getHours();
    var part = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    var hero = function (eyebrow, title, text, btn, href) {
      $("[data-hero-eyebrow]", root).textContent = eyebrow;
      $("[data-hero-title]", root).textContent = title;
      $("[data-hero-text]", root).textContent = text;
      var b = $("[data-hero-btn]", root);
      if (btn) { b.textContent = btn; b.href = href; show(b, true); }
      show($("[data-hero]", root), true);
    };
    shellMe.then(function (u) {
      $("[data-greet]", root).textContent = part + ", " + firstName(u) + ".";
      if (!u.emailVerified) { $("[data-email]", root).textContent = u.email; show($("[data-verify]", root), true); }
      if (!u.profileComplete && u.role !== "admin") {
        show(hLoading, false);
        $("[data-sub]", root).textContent = "One step before TOP can unlock your tests.";
        var pf = $("[data-profile-form]", root);
        pf.elements.name.value = u.name || "";
        if (u.class) pf.elements.class.value = u.class;
        show($("[data-profile]", root), true);
        onSubmit(pf, function () { return api("/api/auth/me", { method: "PATCH", body: formData(pf) }).then(function () { location.reload(); }); });
        return;
      }
      var showWelcome = function () {
        $("[data-welcome-title]", root).textContent = "Welcome, " + firstName(u);
        show($("[data-welcome]", root), true);
        $("[data-welcome-close]", root).addEventListener("click", function () {
          show($("[data-welcome]", root), false);
          api("/api/auth/welcome", { method: "POST" }).catch(function () {});
        });
      };
      if (u.status === "pending") {
        show(hLoading, false);
        $("[data-sub]", root).textContent = "Your account is waiting for approval.";
        if (!u.welcomed) showWelcome();
        show($("[data-pending]", root), true);
        return;
      }
      return Promise.all([shellData, api("/api/analysis")]).then(function (r) {
        show(hLoading, false);
        var tests = allTests(r[0]), attempts = forExam(r[1].attempts, r[0].exam);
        if (!u.welcomed && !attempts.length) showWelcome();
        var inProg = tests.filter(function (t) { return t.status === "in_progress"; })[0];
        var openAll = tests.filter(function (t) { return t.status === "open"; });
        var open = openAll.filter(function (t) { return t.kind !== "chapter"; })[0] || openAll[0];
        var soon = tests.filter(function (t) { return t.status === "upcoming"; }).sort(function (a, b) { return a.opensAt - b.opensAt; })[0];
        var doneN = tests.filter(function (t) { return t.status === "done"; }).length;
        $("[data-sub]", root).textContent = tests.length ? ((EXAM_LABEL[r[0].exam] || "") + " · " + doneN + " of " + tests.length + " tests done" + (u.class ? " · " + u.class : "")) : "TOP Test Series";
        if (inProg) hero("In progress", inProg.title, "Your timer is running. Pick up where you left off.", "Resume", "/test/?id=" + inProg.id);
        else if (open) hero(attempts.length ? "Next up" : "Start here", open.title, open.questionCount + " questions · " + open.durationMin + " minutes" + (open.closesAt ? " · closes " + fmtDate(open.closesAt) : ""), "Start", "/test/?id=" + open.id);
        else if (soon) hero("Next test", soon.title, "Opens " + fmtDate(soon.opensAt) + ".", "See all tests", "/account/tests/");
        else if (tests.length) hero("All caught up", "You have finished every test unlocked so far.", "New tests will appear here as TOP adds them.", attempts.length ? "See your analysis" : null, "/account/analysis/");
        else hero("Coming soon", "Your tests will appear here", "Your account is approved. TOP will unlock your test series soon.");

        if (!attempts.length) { show($("[data-preview]", root), true); return; }
        // Progress tiles follow full-length mocks when there are any; chapter tests otherwise.
        var mocks = attempts.filter(function (a) { return a.kind !== "chapter"; });
        var basis = mocks.length ? mocks : attempts;
        var last = basis[basis.length - 1];
        var ps = basis.map(function (a) { return pct(a.score, a.max); });
        var tiles = $("[data-tiles]", root);
        tiles.append(
          tile(last.score + " / " + last.max, mocks.length ? "Latest mock" : "Latest score", last.title),
          tile(Math.max.apply(null, ps) + "%", mocks.length ? "Best mock" : "Best"),
          tile(Math.round(ps.reduce(function (a, b) { return a + b; }, 0) / ps.length) + "%", mocks.length ? "Mock average" : "Average"),
          tile(String(attempts.length), attempts.length === 1 ? "Test taken" : "Tests taken", mocks.length ? mocks.length + " mocks · " + (attempts.length - mocks.length) + " chapter" : "")
        );
        // Wins: only what this student's own results show, framed positively.
        var W = $("[data-wins]", root), win = function (kind, title, text) {
          W.append(el("li", { class: "win win-" + kind }, [el("strong", { text: title }), el("span", { text: text })]));
        };
        if (basis.length >= 2) {
          var first = ps[0], best = Math.max.apply(null, ps), up = best - first;
          if (up > 0) win("up", first + "% → " + best + "%", "Your " + (mocks.length ? "mock" : "test") + " score went from " + first + "% in your first to " + best + "% at your best. That is real progress.");
          else win("star", best + "% best", "Your best score so far. Keep building on it.");
        } else win("star", ps[0] + "% first score", "Your starting line. Every test from here shows how far you have come.");
        var G = gains(attempts);
        var strong = G.filter(function (g) { return g.pct >= 75; }).sort(function (x, y) { return y.pct - x.pct; });
        if (strong.length) {
          var names = strong.slice(0, 2).map(function (g) { return g.name.split(" · ")[1] || g.name; });
          win("strong", strong.length + (strong.length === 1 ? " strong topic" : " strong topics"), "You score 75% or more in " + (strong.length === 1 ? names[0] + "." : "topics like " + names[0] + "."));
        }
        var subjP = {};
        basis.forEach(function (a) { Object.keys(a.bySubject).forEach(function (k) { var x = a.bySubject[k], m = subjP[k] || (subjP[k] = { s: 0, m: 0 }); m.s += x.score; m.m += x.max; }); });
        var subjs = Object.keys(subjP);
        if (subjs.length >= 2) {
          var top = subjs.sort(function (x, y) { return subjP[y].s / subjP[y].m - subjP[x].s / subjP[x].m; })[0];
          win("subject", top, "Your strongest subject, at " + pct(subjP[top].s, subjP[top].m) + "%.");
        }
        win("streak", attempts.length + (attempts.length === 1 ? " test done" : " tests done"), "Each test you finish makes the real exam feel more familiar.");
        var next = G.filter(function (g) { return g.lost > 0; })[0];
        if (next) {
          var lu = $("[data-levelup]", root);
          lu.innerHTML = "";
          lu.append(el("span", { class: "lu-tag", text: "Next level-up" }), el("span", {}, [el("strong", { text: next.name.split(" · ")[1] || next.name }), " is where your next marks are waiting."]), el("span", { class: "lu-go", text: "See how →" }));
          show(lu, true);
        }
        show($("[data-progress]", root), true);
      });
    }).catch(function (e) { hLoading.textContent = e.message; });
  }

  if (page === "tests") {
    var tLoading = $("[data-loading]", root);
    var TS = { tests: [], series: "all", kind: "full", filter: "all", q: "", subject: "all" };
    var statusLabel = function (t) {
      return { done: "Completed", in_progress: "In progress", upcoming: "Opens " + fmtDate(t.opensAt), closed: "Closed", open: "Not attempted" }[t.status];
    };
    var card = function (t) {
      var action;
      if (t.status === "done") action = el("div", { class: "tc-done" }, [el("strong", { text: t.score === null ? "Scoring…" : t.score + " / " + t.maxScore }), el("a", { class: "btn btn-outline btn-sm", href: "/result/?attempt=" + t.attemptId, text: "View result" })]);
      else if (t.status === "in_progress") action = el("a", { class: "btn btn-gold btn-sm", href: "/test/?id=" + t.id, text: "Resume" });
      else if (t.status === "open") action = el("a", { class: "btn btn-primary btn-sm", href: "/test/?id=" + t.id, text: "Start" });
      else action = null;
      var chips = [t.questionCount + " questions", t.durationMin + " min"];
      if (t.status === "open" && t.closesAt) chips.push("Closes " + fmtDate(t.closesAt));
      return el("li", { class: "test-card st-" + t.status }, [
        el("div", { class: "tc-main" }, [
          el("p", { class: "tc-status" }, [el("span", { text: statusLabel(t) })]),
          el("h2", { text: t.title }),
          el("p", { class: "tc-series" }, [t.kind === "chapter" ? (t.subjects || []).map(function (x) { return el("span", { class: subjClass(x), text: x }); })[0] || null : null, " " + t.seriesTitle]),
          el("ul", { class: "tc-chips" }, chips.map(function (c) { return el("li", { text: c }); }).concat(!t.published ? [el("li", { class: "is-hidden-chip", text: "Hidden from students" })] : [])),
        ]),
        action,
      ]);
    };
    var draw = function () {
      var inKind = TS.tests.filter(function (t) { return (TS.series === "all" || String(t.seriesId) === TS.series) && (t.kind || "full") === TS.kind; });
      // Subject chips for chapter tests.
      var sc = $("[data-subject-chips]", root), subs = [];
      inKind.forEach(function (t) { (t.subjects || []).forEach(function (x) { if (subs.indexOf(x) === -1) subs.push(x); }); });
      if (TS.kind === "chapter" && subs.length > 1) {
        if (subs.indexOf(TS.subject) === -1) TS.subject = "all";
        sc.innerHTML = "";
        ["all"].concat(subs).forEach(function (x) { sc.append(el("button", { type: "button", class: x === TS.subject ? "is-on" : "", "data-subject": x, text: x === "all" ? "All subjects" : x })); });
        show(sc, true);
      } else { TS.subject = "all"; show(sc, false); }
      var base = inKind.filter(function (t) { return TS.subject === "all" || (t.subjects || []).indexOf(TS.subject) !== -1; });
      var counts = { all: base.length, todo: 0, done: 0 };
      base.forEach(function (t) { if (t.attemptId) counts.done++; else counts.todo++; });
      $$("[data-filter]", root).forEach(function (b) { $("span", b).textContent = "(" + counts[b.getAttribute("data-filter")] + ")"; });
      var q = TS.q.trim().toLowerCase();
      var rows = base.filter(function (t) {
        if (TS.filter === "todo" && t.attemptId) return false;
        if (TS.filter === "done" && !t.attemptId) return false;
        return !q || (t.title + " " + t.seriesTitle).toLowerCase().indexOf(q) !== -1;
      });
      var list = $("[data-list]", root); list.innerHTML = "";
      rows.forEach(function (t) { list.append(card(t)); });
      show($("[data-none]", root), !rows.length);
    };
    var segment = function (wrap, attr, key) {
      wrap.addEventListener("click", function (e) {
        var b = e.target.closest("[" + attr + "]"); if (!b) return;
        $$("[" + attr + "]", wrap).forEach(function (x) { x.classList.toggle("is-on", x === b); });
        TS[key] = b.getAttribute(attr); draw();
      });
    };
    segment($("[data-filters]", root), "data-filter", "filter");
    segment($("[data-kind-tabs]", root), "data-kind", "kind");
    segment($("[data-series-tabs]", root), "data-series-id", "series");
    segment($("[data-subject-chips]", root), "data-subject", "subject");
    $("[data-search]", root).addEventListener("input", function (e) { TS.q = e.target.value; draw(); });

    shellMe.then(function (u) {
      if (u.status === "pending") { show(tLoading, false); show($("[data-pending]", root), true); return; }
      return shellData.then(function (d) {
        show(tLoading, false);
        TS.tests = allTests(d);
        if (!d.series.length) { show($("[data-empty]", root), true); return; }
        if (d.series.length > 1) {
          var st = $("[data-series-tabs]", root);
          st.append(el("button", { type: "button", class: "is-on", "data-series-id": "all", text: "All series" }));
          d.series.forEach(function (s) { st.append(el("button", { type: "button", "data-series-id": String(s.id), text: s.title })); });
          show(st, true);
        } else $("[data-sub]", root).textContent = d.series[0].title;
        if (d.series.length > 1) $("[data-sub]", root).textContent = (EXAM_LABEL[d.exam] || "") + " · " + TS.tests.length + " tests";
        // Chapter-wise tests: the switch appears only once TOP adds a chapter test.
        var hasCh = TS.tests.some(function (t) { return t.kind === "chapter"; }), hasFull = TS.tests.some(function (t) { return t.kind !== "chapter"; });
        if (hasCh && hasFull) show($("[data-kind-tabs]", root), true);
        if (hasCh && !hasFull) TS.kind = "chapter";
        show($("[data-browser]", root), true);
        draw();
      });
    }).catch(function (e) { tLoading.textContent = e.message; });
  }

  if (page === "analysis") {
    var aLoading = $("[data-loading]", root);
    var SUBJ_ORDER = ["Physics", "Chemistry", "Mathematics", "Biology"];
    var SUBJ_COLOR = { Physics: "#2f6fe0", Chemistry: "#c25a00", Mathematics: "#d4a017", Biology: "#22a06b" };
    var sortSubj = function (a, b) { var x = SUBJ_ORDER.indexOf(a), y = SUBJ_ORDER.indexOf(b); return (x === -1 ? 9 : x) - (y === -1 ? 9 : y) || a.localeCompare(b); };
    var round1 = function (n) { return Math.round(n * 10) / 10; };
    var sum = function (arr) { return arr.reduce(function (a, b) { return a + b; }, 0); };
    var head = function (t, cols) { t.innerHTML = ""; t.append(el("thead", {}, [el("tr", {}, cols.map(function (h) { return el("th", { text: h }); }))])); var b = el("tbody"); t.append(b); return b; };
    var cell = function (x) { return el("td", {}, [x === null || x === undefined ? "–" : x]); };
    var shortTitle = function (t) { return t.replace(/^(JEE Main|JEE Advanced|NEET)\s+/i, "").replace(/\s*\(chapter test\)$/i, ""); };

    // A small line chart: one y-axis (0–100%), thin lines, ringed dots, a tooltip on every point.
    var NS = "http://www.w3.org/2000/svg";
    var svgEl = function (tag, attrs, kids) {
      var n = document.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      (kids || []).forEach(function (c) { if (c) n.append(c.nodeType ? c : document.createTextNode(String(c))); });
      return n;
    };
    var lineChart = function (box, labels, series) {
      box.innerHTML = "";
      var W = Math.max(320, box.clientWidth || 640), H = 250, L = 40, R = 16, T = 14, B = 34;
      var vals = []; series.forEach(function (sr) { sr.values.forEach(function (v) { if (v !== null) vals.push(v); }); });
      var lo = Math.min(0, Math.floor(Math.min.apply(null, vals.concat([0])) / 25) * 25);
      var x = function (i) { return labels.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (labels.length - 1); };
      var y = function (v) { return T + ((100 - v) * (H - T - B)) / (100 - lo); };
      var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img", "aria-label": "Score trend chart. The test history table below has the same numbers." });
      for (var g = lo; g <= 100; g += 25) {
        svg.append(svgEl("line", { x1: L, x2: W - R, y1: y(g), y2: y(g), class: g === 0 ? "ch-base" : "ch-grid" }));
        svg.append(svgEl("text", { x: L - 8, y: y(g) + 4, class: "ch-tick", "text-anchor": "end" }, [g + "%"]));
      }
      var every = Math.ceil(labels.length / Math.max(1, Math.floor((W - L - R) / 70)));
      labels.forEach(function (lb, i) {
        if (i % every && i !== labels.length - 1) return;
        svg.append(svgEl("text", { x: x(i), y: H - 10, class: "ch-tick", "text-anchor": "middle" }, [lb.length > 12 ? lb.slice(0, 11) + "…" : lb]));
      });
      series.forEach(function (sr) {
        var d = "", pen = false;
        sr.values.forEach(function (v, i) { if (v === null) { pen = false; return; } d += (pen ? "L" : "M") + x(i) + " " + y(v); pen = true; });
        if (d) svg.append(svgEl("path", { d: d, fill: "none", stroke: sr.color, "stroke-width": sr.width || 2, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": sr.dash || "none", opacity: sr.faint ? 0.85 : 1 }));
      });
      series.forEach(function (sr) {
        if (sr.noDots) return;
        sr.values.forEach(function (v, i) {
          if (v === null) return;
          var hit = svgEl("g", { class: "ch-pt", tabindex: "0" }, [
            svgEl("title", {}, [sr.name + ", " + sr.titles[i] + ": " + v + "%"]),
            svgEl("circle", { cx: x(i), cy: y(v), r: 12, fill: "transparent" }),
            svgEl("circle", { cx: x(i), cy: y(v), r: sr.r || 4.5, fill: sr.color, stroke: "#fff", "stroke-width": 2 }),
          ]);
          svg.append(hit);
        });
      });
      // Label only the latest point of the main series.
      var main = series[0], last = main.values.length - 1;
      if (main.values[last] !== null) svg.append(svgEl("text", { x: Math.min(x(last), W - R - 4), y: y(main.values[last]) - 12, class: "ch-end", "text-anchor": "end" }, [main.values[last] + "%"]));
      box.append(svg);
    };

    Promise.all([shellData, api("/api/analysis")]).then(function (r) {
      show(aLoading, false);
      var ctx = r[0], ALL = forExam(r[1].attempts, ctx.exam);
      var chapterTotal = allTests(ctx).filter(function (t) { return t.kind === "chapter"; }).length;
      if (!ALL.length) { show($("[data-empty]", root), true); return; }
      var hasFull = ALL.some(function (a) { return a.kind !== "chapter"; }), hasCh = ALL.some(function (a) { return a.kind === "chapter"; });
      $$("[data-scope-id]", root).forEach(function (b) {
        var id = b.getAttribute("data-scope-id");
        if ((id === "full" && !hasFull) || (id === "chapter" && !hasCh) || (id === "all" && !(hasFull && hasCh))) b.hidden = true;
      });
      show($("[data-scope]", root), hasFull && hasCh);
      var scope = hasFull ? "full" : "chapter";

      var topicSubj = null, historyPage = 1;
      var draw = function () {
        $$("[data-scope-id]", root).forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-scope-id") === scope); });
        var A = ALL.filter(function (a) { return scope === "all" || (scope === "chapter" ? a.kind === "chapter" : a.kind !== "chapter"); });
        var kindWord = scope === "full" ? "full-length mock" : scope === "chapter" ? "chapter test" : "test";
        $("[data-sub]", root).textContent = (EXAM_LABEL[ctx.exam] || "All exams") + " · " + A.length + " " + kindWord + (A.length === 1 ? "" : "s") + " taken" +
          (scope === "chapter" && chapterTotal ? " of " + chapterTotal : "");
        var chron = A.slice().sort(function (a, b) { return a.submittedAt - b.submittedAt; });
        var ps = chron.map(function (a) { return pct(a.score, a.max); });
        var answered = sum(A.map(function (a) { return a.correct + a.wrong + a.partial; }));
        var totalQ = sum(A.map(function (a) { return a.correct + a.wrong + a.partial + a.skipped; }));
        var secs = sum(A.map(function (a) { return a.timeUsed; }));
        var neg = Math.abs(sum(A.map(function (a) { return a.negative; })));
        var avg = Math.round(sum(ps) / ps.length), acc = pct(sum(A.map(function (a) { return a.correct; })), answered), att = pct(answered, totalQ);

        // 1. Headline numbers
        var kpi = function (label, value, sub, tone) {
          return el("div", { class: "kpi" + (tone ? " kpi-" + tone : "") }, [el("span", { class: "kpi-label", text: label }), el("strong", { text: value }), el("small", { text: sub })]);
        };
        var K = $("[data-kpis]", root); K.innerHTML = "";
        K.append(
          kpi("Average score", avg + "%", "best " + Math.max.apply(null, ps) + "%" + (A.length > 1 ? " · latest " + ps[ps.length - 1] + "%" : ""), "blue"),
          kpi("Accuracy", acc + "%", "of the questions you answered", "green"),
          kpi("Attempted", att + "%", (totalQ - answered) + " questions left out", "yellow"),
          kpi("Negative marks", neg ? "−" + round1(neg) : "0", "lost to wrong answers", "red")
        );

        // Subjects (used by takeaways and the subject cards)
        var S = {};
        A.forEach(function (a) {
          Object.keys(a.bySubject).forEach(function (k) {
            var x = a.bySubject[k], m = S[k] || (S[k] = { score: 0, max: 0, correct: 0, wrong: 0, skipped: 0, total: 0, secs: 0, neg: 0 });
            m.score += x.score; m.max += x.max; m.correct += x.correct; m.wrong += x.wrong + (x.partial || 0); m.skipped += x.skipped; m.total += x.total;
            m.secs += a.timeBySubject[k] || 0; m.neg += Math.abs((a.negBySubject || {})[k] || 0);
          });
        });
        var subjNames = Object.keys(S).sort(sortSubj);
        var G = gains(A);
        var tt = {}; A.forEach(function (a) { Object.keys(a.timeByTopic).forEach(function (k) { tt[k] = (tt[k] || 0) + a.timeByTopic[k]; }); });
        var TB = { correct: 0, wrong: 0, skipped: 0 }, nC = 0, nW = 0, slow = 0, usedPct = [];
        A.forEach(function (a) {
          TB.correct += a.timeByStatus.correct; TB.wrong += a.timeByStatus.wrong; TB.skipped += a.timeByStatus.skipped;
          nC += a.correct; nW += a.wrong + a.partial; slow += a.slowWrong;
          if (a.kind !== "chapter" && a.durationMin) usedPct.push(pct(a.timeUsed, a.durationMin * 60));
        });

        // 2. Key takeaways, in plain words
        var T = $("[data-takeaways]", root); T.innerHTML = "";
        var say = function (icon, parts) { T.append(el("li", { class: "tk tk-" + icon }, parts)); };
        var topGain = G.filter(function (g) { return g.lost > 0; })[0];
        if (topGain) {
          var tp = topGain.name.split(" · ");
          say("target", ["Start with ", el("strong", { text: tp[1] || tp[0] }), tp[1] ? " (" + tp[0] + ")" : "", ". It cost you ", el("strong", { text: round1(topGain.lost) + " marks" }),
            " across " + [topGain.wrong ? topGain.wrong + " wrong" : "", topGain.skipped ? topGain.skipped + " left out" : ""].filter(Boolean).join(" and ") + "."]);
        }
        if (subjNames.length >= 2) {
          var byP = subjNames.slice().sort(function (x, y) { return pct(S[y].score, S[y].max) - pct(S[x].score, S[x].max); });
          var hi = byP[0], lo = byP[byP.length - 1];
          say("subject", [el("strong", { text: hi }), " is your strongest subject at " + pct(S[hi].score, S[hi].max) + "%; ", el("strong", { text: lo }), " needs the most work at " + pct(S[lo].score, S[lo].max) + "%."]);
        }
        if (chron.length >= 2 && scope === "full") {
          var d = ps[ps.length - 1] - ps[ps.length - 2];
          say(d >= 0 ? "up" : "down", ["Your latest test scored ", el("strong", { text: ps[ps.length - 1] + "%" }),
            d === 0 ? ", the same as the one before." : [", ", el("strong", { text: Math.abs(d) + " points " + (d > 0 ? "up" : "down") }), " on the one before."]].flat());
        }
        // By difficulty (only tests built from the question bank have levels)
        var DY = {};
        A.forEach(function (a) { Object.keys(a.byDifficulty || {}).forEach(function (k) {
          var x = a.byDifficulty[k], m = DY[k] || (DY[k] = { correct: 0, wrong: 0, partial: 0, skipped: 0, total: 0, secs: 0, lost: 0 });
          Object.keys(m).forEach(function (f) { m[f] += x[f] || 0; });
        }); });
        var easy = ["1", "2"].reduce(function (o, k) { var m = DY[k]; if (m) { o.total += m.total; o.correct += m.correct; o.lost += m.lost; } return o; }, { total: 0, correct: 0, lost: 0 });
        if (easy.total >= 4 && easy.lost > 0 && pct(easy.correct, easy.total) < 85)
          say("target", ["On the easier questions (levels 1–2) you got ", el("strong", { text: pct(easy.correct, easy.total) + "%" }), " right and lost ", el("strong", { text: round1(easy.lost) + " marks" }), ". These are the quickest marks to win back: slow down and check them."]);
        if (neg >= 4 && acc < 80) say("warn", ["Wrong answers cost you ", el("strong", { text: round1(neg) + " negative marks" }), ". When you can't narrow a question to two options, leaving it is often the better choice."]);
        else if (slow) say("clock", [el("strong", { text: String(slow) }), slow === 1 ? " question" : " questions", " took over twice your usual time and were still wrong. Mark such a question for review and move on."]);

        // 3. Score trend
        var trendCard = $("[data-trend-card]", root);
        show(trendCard, chron.length >= 2);
        var renderChart = function () {
          var titles = chron.map(function (a) { return a.title; });
          var series = [{ name: "You", color: "#14284b", values: ps, titles: titles, width: 2.5, r: 5 }];
          if (chron.some(function (a) { return a.batchAvg !== null; })) series.push({ name: "Batch average", color: "#98a1b3", values: chron.map(function (a) { return a.batchAvg; }), titles: titles, dash: "6 4", r: 3.5 });
          if ($("[data-show-subjects]", root).checked && scope !== "chapter") subjNames.forEach(function (k) {
            series.push({ name: k, color: SUBJ_COLOR[k] || "#6b7487", values: chron.map(function (a) { var x = a.bySubject[k]; return x ? pct(x.score, x.max) : null; }), titles: titles, width: 1.75, r: 3.5, faint: true });
          });
          lineChart($("[data-chart]", root), chron.map(function (a) { return shortTitle(a.title); }), series);
          var lg = $("[data-legend]", root); lg.innerHTML = "";
          series.forEach(function (sr) { lg.append(el("li", {}, [el("span", { class: "lg-swatch" + (sr.dash ? " is-dashed" : ""), style: "--sw:" + sr.color }), sr.name])); });
        };
        show($("[data-show-subjects]", root).closest("label"), scope !== "chapter");
        if (chron.length >= 2) renderChart();
        $("[data-show-subjects]", root).onchange = renderChart;
        window.onresize = function () { if (chron.length >= 2) renderChart(); };

        // 4. Subject cards
        var SC = $("[data-subjects]", root); SC.innerHTML = "";
        subjNames.forEach(function (k) {
          var m = S[k], p = pct(m.score, m.max);
          var withS = chron.filter(function (a) { return a.bySubject[k]; }).map(function (a) { return pct(a.bySubject[k].score, a.bySubject[k].max); });
          var trend = null;
          if (withS.length >= 2 && scope === "full") {
            var lastV = withS[withS.length - 1], prev = withS.slice(0, -1), diff = Math.round(lastV - sum(prev) / prev.length);
            trend = el("span", { class: "trend-pill " + (diff > 0 ? "is-up" : diff < 0 ? "is-down" : ""), title: "Latest test compared with your average before it", text: (diff > 0 ? "▲ " : diff < 0 ? "▼ " : "") + Math.abs(diff) + " pts" });
          }
          SC.append(el("div", { class: "subj-card" }, [
            el("div", { class: "sc-top" }, [el("span", { class: subjClass(k), text: k }), trend]),
            el("strong", { class: "sc-pct", text: p + "%" }),
            el("div", { class: "sc-bar lvl-" + level(p) }, [el("span", { style: "width:" + Math.max(0, Math.min(100, p)) + "%" })]),
            el("dl", { class: "sc-stats" }, [
              el("div", {}, [el("dt", { text: "Accuracy" }), el("dd", { text: pct(m.correct, m.correct + m.wrong) + "%" })]),
              el("div", {}, [el("dt", { text: "Attempted" }), el("dd", { text: pct(m.correct + m.wrong, m.total) + "%" })]),
              el("div", {}, [el("dt", { text: "Negative" }), el("dd", { class: m.neg ? "neg" : "", text: m.neg ? "−" + round1(m.neg) : "0" })]),
              el("div", {}, [el("dt", { text: "Per question" }), el("dd", { text: m.secs ? fmtSecs(m.secs / m.total) : "–" })]),
            ]),
          ]));
        });

        // 5. Topics to work on first (top five)
        var GL = $("[data-gain]", root); GL.innerHTML = "";
        gainItems(G, 5).forEach(function (li) { GL.append(li); });

        // 6. All topics, one subject at a time, weakest first
        var tabs = $("[data-topic-subjects]", root); tabs.innerHTML = "";
        var bySubj = {};
        G.forEach(function (g) { var sj = g.name.split(" · ")[0]; (bySubj[sj] = bySubj[sj] || []).push(g); });
        var tSubjects = Object.keys(bySubj).sort(sortSubj);
        if (tSubjects.indexOf(topicSubj) === -1) topicSubj = tSubjects[0];
        var drawTopics = function () {
          $$("button", tabs).forEach(function (b) { b.classList.toggle("is-on", b.textContent === topicSubj); });
          var TL = $("[data-topics]", root); TL.innerHTML = "";
          (bySubj[topicSubj] || []).slice().sort(function (x, y) { return x.pct - y.pct; }).forEach(function (g) {
            var p = Math.max(0, g.pct);
            TL.append(el("li", { class: "lvl-" + level(g.pct) }, [
              el("span", { class: "tl-name", text: g.name.split(" · ")[1] || g.name }),
              el("span", { class: "tl-bar" }, [el("span", { style: "width:" + Math.min(100, p) + "%" })]),
              el("strong", { class: "tl-pct", text: g.pct + "%" }),
              el("small", { class: "tl-sub", text: g.correct + " of " + g.total + " right" + (tt[g.name] ? " · " + fmtSecs(tt[g.name] / g.total) + " each" : "") }),
            ]));
          });
        };
        tSubjects.forEach(function (sj) { tabs.append(el("button", { type: "button", text: sj, onclick: function () { topicSubj = sj; drawTopics(); } })); });
        show(tabs, tSubjects.length > 1);
        drawTopics();

        // 7. Time
        var tot = TB.correct + TB.wrong + TB.skipped, stack = $("[data-time-stack]", root);
        stack.innerHTML = "";
        if (tot) {
          var segs = [["correct", "Right answers", "seg-ok"], ["wrong", "Wrong answers", "seg-bad"], ["skipped", "Left out", "seg-skip"]];
          stack.append(el("div", { class: "stack-bar", role: "img", "aria-label": segs.map(function (g) { return g[1] + " " + pct(TB[g[0]], tot) + "%"; }).join(", ") },
            segs.map(function (g) { return TB[g[0]] ? el("span", { class: g[2], style: "flex:" + TB[g[0]], title: g[1] + ": " + fmtSecs(TB[g[0]]) }) : null; })));
          stack.append(el("ul", { class: "stack-legend" }, segs.map(function (g) {
            return el("li", {}, [el("span", { class: "lg-swatch " + g[2] }), g[1], el("strong", { text: pct(TB[g[0]], tot) + "%" })]);
          })));
        }
        var facts = $("[data-time-facts]", root); facts.innerHTML = "";
        if (secs) facts.append(el("li", {}, ["Average time per question: ", el("strong", { text: fmtSecs(secs / Math.max(1, totalQ)) }), "."]));
        if (nC && nW) facts.append(el("li", {}, ["Right answers took ", el("strong", { text: fmtSecs(TB.correct / nC) }), " each; wrong ones took ", el("strong", { text: fmtSecs(TB.wrong / nW) }), "."]));
        if (usedPct.length) facts.append(el("li", {}, ["You used ", el("strong", { text: Math.round(sum(usedPct) / usedPct.length) + "%" }), " of the time allowed in full-length mocks."]));
        if (!facts.children.length) facts.append(el("li", { text: "Time data appears after your next test." }));

        // Question types
        var TY = {}, typeName = { single: "Single correct", multi: "Multiple correct", numerical: "Numerical" };
        A.forEach(function (a) { Object.keys(a.byType || {}).forEach(function (k) {
          var x = a.byType[k], m = TY[k] || (TY[k] = { correct: 0, wrong: 0, partial: 0, skipped: 0, total: 0, secs: 0 });
          Object.keys(m).forEach(function (f) { m[f] += x[f] || 0; });
        }); });
        var YL = $("[data-types]", root); YL.innerHTML = "";
        ["single", "multi", "numerical"].forEach(function (k) {
          var m = TY[k]; if (!m) return;
          var ans = m.correct + m.wrong + m.partial, a2 = ans ? pct(m.correct, ans) : 0;
          YL.append(el("li", { class: "lvl-" + level(a2) }, [
            el("span", { class: "ty-name" }, [el("strong", { text: typeName[k] }), el("small", { text: m.total + " questions · " + pct(ans, m.total) + "% attempted" + (m.secs ? " · " + fmtSecs(m.secs / m.total) + " each" : "") })]),
            el("span", { class: "ty-acc" }, [el("strong", { text: ans ? a2 + "%" : "–" }), el("small", { text: "accuracy" })]),
          ]));
        });

        var DL = $("[data-diff]", root); DL.innerHTML = "";
        show($("[data-diff-wrap]", root), Object.keys(DY).length > 0);
        ["1", "2", "3", "4", "5"].forEach(function (k) {
          var m = DY[k]; if (!m) return;
          var ans = m.correct + m.wrong + m.partial, a2 = ans ? pct(m.correct, ans) : 0;
          DL.append(el("li", { class: "lvl-" + level(a2) }, [
            el("span", { class: "ty-name" }, [el("strong", {}, [el("span", { class: "level-pill lv-" + k, text: k }), " Level " + k]), el("small", { text: m.total + " questions · " + round1(m.lost) + " marks lost" + (m.secs ? " · " + fmtSecs(m.secs / m.total) + " each" : "") })]),
            el("span", { class: "ty-acc" }, [el("strong", { text: ans ? a2 + "%" : "–" }), el("small", { text: "accuracy" })]),
          ]));
        });

        // Chapter tests
        var chA = A.filter(function (a) { return a.kind === "chapter"; });
        show($("[data-chapters-card]", root), chA.length > 0 && scope !== "full");
        var cg = $("[data-chapters]", root); cg.innerHTML = "";
        $("[data-chapters-note]", root).textContent = "You have taken " + chA.length + (chapterTotal ? " of " + chapterTotal : "") + " chapter tests. Weakest first.";
        chA.slice().sort(function (a, b) { return pct(a.score, a.max) - pct(b.score, b.max); }).forEach(function (a) {
          var p = pct(a.score, a.max), sj = Object.keys(a.bySubject)[0];
          cg.append(el("a", { class: "chapter lvl-" + level(p), href: "/result/?attempt=" + a.id }, [
            el("span", { class: subjClass(sj), text: sj }), el("strong", { text: shortTitle(a.title) }),
            el("span", { class: "chapter-score", text: a.score + " / " + a.max + " · " + p + "%" }), el("small", { text: fmtDate(a.submittedAt) }),
          ]));
        });

        // 8. Test history, newest first, eight a page
        var hb = head($("[data-history]", root), ["Test", "Date", "Score", "Accuracy", "Left out", "Time used", "Batch average"]);
        var rows = chron.slice().reverse();
        rows.forEach(function (a, i) {
          var ans = a.correct + a.wrong + a.partial;
          var tr = el("tr", {}, [
            el("td", {}, [el("a", { href: "/result/?attempt=" + a.id, text: a.kind === "chapter" ? shortTitle(a.title) : a.title }), a.kind === "chapter" && scope !== "chapter" ? el("span", { class: "muted small", text: " · chapter" }) : null]),
            el("td", { class: "nowrap", text: fmtDate(a.submittedAt) }), el("td", { class: "nowrap" }, [el("strong", { text: a.score + " / " + a.max }), el("span", { class: "muted small", text: " " + pct(a.score, a.max) + "%" })]),
            cell(ans ? pct(a.correct, ans) + "%" : null), cell(a.skipped), el("td", { class: "nowrap", text: a.timeUsed ? fmtSecs(a.timeUsed) + " of " + a.durationMin + "m" : "–" }),
            cell(a.batchAvg !== null ? a.batchAvg + "%" : null),
          ]);
          if (i < (historyPage - 1) * 8 || i >= historyPage * 8) tr.hidden = true;
          hb.append(tr);
        });
        var pg = $("[data-history-pager]", root);
        var goHistory = function (n) {
          historyPage = n;
          $$("tbody tr", $("[data-history]", root)).forEach(function (r, i) { r.hidden = i < (n - 1) * 8 || i >= n * 8; });
          pager(pg, rows.length, 8, n, goHistory);
        };
        goHistory(Math.min(historyPage, Math.max(1, Math.ceil(rows.length / 8))));
      };
      $$("[data-scope-id]", root).forEach(function (b) { b.addEventListener("click", function () { scope = b.getAttribute("data-scope-id"); historyPage = 1; draw(); }); });
      show($("[data-body]", root), true);
      draw();
    }).catch(function (e) { aLoading.textContent = e.message; });
  }

  if (page === "profile") {
    shellMe.then(function (u) {
      show($("[data-loading]", root), false);
      $("[data-initial]", root).textContent = (u.name || u.email).charAt(0).toUpperCase();
      $("[data-name]", root).textContent = u.name || "";
      $("[data-email]", root).textContent = u.email;
      $("[data-class]", root).textContent = u.class || (u.role === "admin" ? "Admin" : "");
      var df = $("[data-details]", root);
      df.elements.name.value = u.name || "";
      if (u.class) df.elements.class.value = u.class;
      df.elements.parent_email.value = u.parentEmail || "";
      onSubmit(df, function () {
        show($("[data-ok]", df), false);
        return api("/api/auth/me", { method: "PATCH", body: formData(df) }).then(function (r) {
          $("[data-name]", root).textContent = r.user.name; $("[data-class]", root).textContent = r.user.class;
          $("[data-me-name]").textContent = r.user.name;
          show($("[data-ok]", df), true);
        });
      });
      var pw = $("[data-password]", root);
      if (!u.hasPassword) { $("[data-pw-title]", root).textContent = "Set a password"; show($("[data-current-field]", root), false); }
      onSubmit(pw, function () {
        show($("[data-ok]", pw), false);
        return api("/api/auth/password", { method: "POST", body: formData(pw) }).then(function () { pw.reset(); show($("[data-ok]", pw), true); });
      });
      show($("[data-body]", root), true);
    });
  }

  // ---------- exam player ----------
  if (page === "exam") {
    var testId = param("id");
    var st = { questions: [], answers: {}, seen: {}, times: {}, cur: 0, offset: 0, deadline: 0, attemptId: null, submitting: false, pending: {}, saving: 0, qStart: null, reported: {} };
    var ui = $("[data-ui]", root);
    var fail = function (msg) { show($("[data-loading]", root), false); $("[data-error-text]", root).textContent = msg; show($("[data-error-panel]", root), true); };
    var nowSec = function () { return Date.now() / 1000 + st.offset; };
    var seenKey = function () { return "top-seen-" + st.attemptId; };

    if (!testId) { fail("No test was chosen."); return; }
    api("/api/tests/" + encodeURIComponent(testId) + "/start", { method: "POST" }).then(function (d) {
      if (d.done) { location.replace("/result/?attempt=" + d.attemptId); return; }
      st.offset = d.serverNow - Date.now() / 1000;
      st.deadline = d.attempt.deadline;
      st.attemptId = d.attempt.id;
      st.answers = d.attempt.answers || {};
      st.times = d.attempt.times || {};
      st.questions = d.questions;
      st.test = d.test;
      try { st.seen = JSON.parse(localStorage.getItem(seenKey()) || "{}"); } catch (_) { st.seen = {}; }
      document.title = d.test.title + " | TOP Test Series";
      $$("[data-title]", root).forEach(function (n) { n.textContent = d.test.title; });
      show($("[data-loading]", root), false);
      var fresh = !Object.keys(st.answers).length && !Object.keys(st.seen).length;
      if (fresh) intro(); else begin();
    }).catch(function (e) { if (e.status === 401) return toLogin(); fail(e.message); });

    // Numbered instructions built from the test itself, so every pattern (JEE Main, Advanced, NEET) gets its own rules.
    var typeNames = { single: "single-correct", multi: "multiple-correct", numerical: "numerical" };
    var sign = function (n) { return n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0"; };
    var buildSteps = function () {
      var t = st.test, Q = st.questions, steps = [];
      var secs = t.sections.map(function (sec, i) { return { name: sec.name, qs: Q.filter(function (q) { return q.section === i; }) }; }).filter(function (x) { return x.qs.length; });
      var max = Q.reduce(function (a, q) { return a + q.marks[0]; }, 0);
      steps.push("The test has " + Q.length + " questions for " + max + " marks, and lasts " + t.durationMin + " minutes.");
      if (secs.length > 1) steps.push("It has " + secs.length + " sections: " + secs.map(function (x) { return x.name; }).join(", ") + ". Switch between them with the tabs at the top.");
      secs.forEach(function (x) {
        var byType = {};
        x.qs.forEach(function (q) { byType[q.type] = (byType[q.type] || 0) + 1; });
        steps.push((secs.length > 1 ? x.name + ": " : "") + x.qs.length + " questions (" + Object.keys(byType).map(function (k) { return byType[k] + " " + typeNames[k]; }).join(", ") + ").");
      });
      var rules = {};
      Q.forEach(function (q) {
        var key = q.type + q.marks.join() + (q.partial || "");
        if (rules[key]) return;
        var r = typeNames[q.type].charAt(0).toUpperCase() + typeNames[q.type].slice(1) + " questions: " + sign(q.marks[0]) + " for a correct answer, " + sign(q.marks[1]) + " for a wrong one, 0 if not answered.";
        if (q.partial === "jee_adv") r = "Multiple-correct questions: " + sign(q.marks[0]) + " if you choose all the correct options and nothing else; +1 for each correct option if you choose only correct options; " + sign(q.marks[1]) + " if any chosen option is wrong; 0 if not answered.";
        if (q.type === "numerical") r += " Type the number with the on-screen box.";
        rules[key] = r;
      });
      Object.keys(rules).forEach(function (k) { steps.push(rules[k]); });
      steps.push("Save & next saves your answer and moves on. Mark for review & next flags a question to come back to; an answer marked for review still counts.");
      steps.push("The timer starts when you press Start and keeps running if you close the page. The test submits itself when time runs out.");
      return steps;
    };
    var fillSteps = function (list, extra) {
      list.innerHTML = "";
      buildSteps().forEach(function (txt) { list.append(el("li", { text: txt })); });
      if (st.test.instructions) { extra.textContent = st.test.instructions; show(extra, true); }
    };

    var intro = function () {
      var t = st.test, box = $("[data-intro]", root);
      $("[data-series]", box).textContent = t.series;
      var facts = $("[data-facts]", box);
      var mins = Math.max(0, Math.round((st.deadline - nowSec()) / 60));
      [[st.questions.length, "questions"], [mins, "minutes"], [t.sections.length, t.sections.length === 1 ? "section" : "sections"]].forEach(function (f) {
        facts.append(el("li", {}, [el("strong", { text: f[0] }), " " + f[1]]));
      });
      fillSteps($("[data-steps]", box), $("[data-instructions]", box));
      show(box, true);
      var agree = $("[data-agree]", box), go1 = $("[data-begin]", box);
      agree.addEventListener("change", function () { go1.disabled = !agree.checked; });
      go1.addEventListener("click", function () { show(box, false); begin(); });
    };

    var begin = function () {
      show(ui, true);
      document.body.classList.add("exam-running");
      var secs = $("[data-sections]", root);
      st.test.sections.forEach(function (s, i) {
        if (!st.questions.some(function (q) { return q.section === i; })) return;
        secs.append(el("button", { type: "button", "data-sec": i, text: s.name, onclick: function () { go(st.questions.findIndex(function (q) { return q.section === i; })); } }));
      });
      $("[data-prev]", root).addEventListener("click", function () { go(st.cur - 1); });
      $("[data-next]", root).addEventListener("click", function () { go(st.cur + 1); });
      $("[data-clear]", root).addEventListener("click", function () { st.commit = null; setAnswer(cq(), null, false); renderQuestion(); renderPalette(); });
      $("[data-review]", root).addEventListener("click", function () {
        commitTyped();
        var q = cq(), a = st.answers[q.id]; setAnswer(q, a ? a.v : null, true); go(st.cur + 1);
      });
      $("[data-submit]", root).addEventListener("click", confirmSubmit);
      $("[data-report]", root).addEventListener("click", function () {
        var q = cq();
        reportQuestion(root, q.id, "question " + (st.cur + 1), function () { st.reported[q.id] = 1; renderQuestion(); saveState("Report sent. Thank you.", "is-ok"); });
      });
      $$("dialog [data-close]", root).forEach(function (b) { b.addEventListener("click", function () { b.closest("dialog").close(); }); });
      $("[data-open-instr]", root).addEventListener("click", function () {
        fillSteps($("[data-instr-steps]", root), $("[data-instr-extra]", root));
        $("[data-instr]", root).showModal();
      });
      $("[data-open-paper]", root).addEventListener("click", openPaper);
      var size = Number(localStorage.getItem("top-text-size") || 0);
      var applySize = function () { root.setAttribute("data-size", String(size)); try { localStorage.setItem("top-text-size", String(size)); } catch (_) {} };
      applySize();
      $$("[data-font]", root).forEach(function (b) { b.addEventListener("click", function () { size = Math.max(-1, Math.min(3, size + Number(b.getAttribute("data-font")))); applySize(); }); });
      document.addEventListener("visibilitychange", function () { if (document.hidden) stopClock(); else st.qStart = Date.now(); });
      $("[data-cancel]", root).addEventListener("click", function () { $("[data-confirm]", root).close(); });
      $("[data-confirm-submit]", root).addEventListener("click", function () { $("[data-confirm]", root).close(); submit(false); });
      window.addEventListener("beforeunload", beforeUnload);
      document.addEventListener("keydown", function (e) {
        if (e.target.matches("input[type=text], input[inputmode], textarea")) return;
        if ($("dialog[open]", root)) return;
        if (e.key === "ArrowRight") go(st.cur + 1);
        if (e.key === "ArrowLeft") go(st.cur - 1);
      });
      setInterval(tick, 500); tick();
      setInterval(flush, 5000);
      go(0);
    };
    var beforeUnload = function (e) { if (!st.submitting) { e.preventDefault(); e.returnValue = ""; } };
    var cq = function () { return st.questions[st.cur]; };

    // A typed numerical answer is saved shortly after typing stops, or straight away when leaving the question.
    var commitTyped = function () { if (st.commit) { var c = st.commit; st.commit = null; c(); } };
    var go = function (i) {
      if (i < 0 || i >= st.questions.length) return;
      commitTyped();
      if (st.questions[st.cur] && st.qStart) stopClock();
      st.cur = i;
      st.qStart = document.hidden ? null : Date.now();
      st.seen[cq().id] = 1;
      try { localStorage.setItem(seenKey(), JSON.stringify(st.seen)); } catch (_) {}
      renderQuestion(); renderPalette();
      $(".exam-q", root).scrollIntoView({ block: "start", behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
    };

    // Time spent on each question is recorded (pauses while the page is hidden) and saved with the answers.
    var stopClock = function () {
      if (!st.qStart) return;
      var q = cq(), add = (Date.now() - st.qStart) / 1000;
      st.qStart = null;
      if (add < 0.5) return;
      st.times[q.id] = Math.round((st.times[q.id] || 0) + add);
      st.pending[q.id] = Object.assign({}, st.pending[q.id] || { questionId: q.id }, { t: st.times[q.id] });
    };

    var openPaper = function () {
      commitTyped();
      var wrap = $("[data-paper-list]", root); wrap.innerHTML = "";
      st.test.sections.forEach(function (sec, si) {
        var items = [];
        st.questions.forEach(function (q, i) {
          if (q.section !== si) return;
          var s = stateOf(q);
          var text = q.body.length > 160 ? q.body.slice(0, 160) + "…" : q.body;
          items.push(el("li", {}, [el("button", { type: "button", class: "paper-q", onclick: function () { $("[data-paper]", root).close(); go(i); } }, [
            el("span", { class: "pal-dot" + (s.answered ? " is-answered" : s.seen ? " is-seen" : "") + (s.review ? " is-review" : "") }),
            el("strong", { text: "Q" + (i + 1) }), el("span", { class: "paper-text", text: text }),
          ])]));
        });
        if (items.length) wrap.append(el("h3", { text: sec.name }), el("ol", { class: "paper-qs" }, items));
      });
      renderMath(wrap);
      $("[data-paper]", root).showModal();
    };

    var renderQuestion = function () {
      var q = cq(), a = st.answers[q.id] || {};
      $("[data-qnum]", root).textContent = "Question " + (st.cur + 1) + " of " + st.questions.length;
      var typeName = { single: "Single correct", multi: "One or more correct", numerical: "Numerical answer" }[q.type];
      $("[data-qmarks]", root).textContent = typeName + " · +" + q.marks[0] + (q.marks[1] ? " / " + q.marks[1] : "") + (q.partial ? " · partial marks" : "");
      var body = $("[data-qbody]", root); body.textContent = q.body; renderMath(body);
      var rb = $("[data-report]", root); rb.disabled = !!st.reported[q.id]; rb.textContent = st.reported[q.id] ? "Reported" : "Report a problem";
      var img = $("[data-qimg]", root);
      if (q.image) { img.src = q.image; show(img, true); } else { img.removeAttribute("src"); show(img, false); }
      var box = $("[data-qanswer]", root); box.innerHTML = "";
      if (q.type === "numerical") {
        var inp = el("input", { type: "text", inputmode: "decimal", class: "q-num", "aria-label": "Your answer", autocomplete: "off", value: a.v === null || a.v === undefined ? "" : a.v });
        var t = null;
        inp.addEventListener("input", function () {
          inp.value = inp.value.replace(/[^0-9.\-]/g, "").slice(0, 20);
          clearTimeout(t);
          st.commit = function () { clearTimeout(t); setAnswer(q, inp.value === "" ? null : inp.value, (st.answers[q.id] || {}).r); renderPalette(); };
          t = setTimeout(commitTyped, 500);
        });
        box.append(el("label", { class: "q-num-label", text: "Your answer" }), inp);
      } else {
        var multi = q.type === "multi";
        var chosen = a.v === null || a.v === undefined ? [] : (Array.isArray(a.v) ? a.v : [a.v]);
        q.options.forEach(function (opt, i) {
          var input = el("input", { type: multi ? "checkbox" : "radio", name: "opt", value: i, checked: chosen.indexOf(i) !== -1 });
          input.addEventListener("change", function () {
            var picked = $$("input[name=opt]:checked", box).map(function (x) { return Number(x.value); });
            setAnswer(q, multi ? (picked.length ? picked : null) : (picked.length ? picked[0] : null), (st.answers[q.id] || {}).r);
            renderPalette();
          });
          var text = el("span", { class: "opt-text", text: opt });
          box.append(el("label", { class: "opt" }, [input, el("span", { class: "opt-key", text: String.fromCharCode(65 + i) }), text]));
          renderMath(text);
        });
      }
      $$("[data-sec]", root).forEach(function (b) { b.classList.toggle("is-on", Number(b.getAttribute("data-sec")) === q.section); });
      $("[data-prev]", root).disabled = st.cur === 0;
    };

    var stateOf = function (q) {
      var a = st.answers[q.id];
      var answered = a && a.v !== null && a.v !== undefined && a.v !== "" && !(Array.isArray(a.v) && !a.v.length);
      return { answered: !!answered, review: !!(a && a.r), seen: !!st.seen[q.id] };
    };
    var renderPalette = function () {
      var q = cq(), grid = $("[data-palette]", root);
      $("[data-pal-title]", root).textContent = (st.test.sections[q.section] || {}).name || "";
      grid.innerHTML = "";
      st.questions.forEach(function (x, i) {
        if (x.section !== q.section) return;
        var s = stateOf(x);
        grid.append(el("button", {
          type: "button", text: i + 1, "aria-label": "Question " + (i + 1),
          "aria-current": i === st.cur ? "true" : null,
          class: "pal-btn" + (s.answered ? " is-answered" : s.seen ? " is-seen" : "") + (s.review ? " is-review" : ""),
          onclick: function () { go(i); },
        }));
      });
    };

    var setAnswer = function (q, v, review) {
      if ((v === null || v === undefined) && !review) delete st.answers[q.id]; else st.answers[q.id] = { v: v, r: !!review };
      st.pending[q.id] = { questionId: q.id, v: v === undefined ? null : v, r: !!review };
      if (st.times[q.id]) st.pending[q.id].t = st.times[q.id];
      flush();
    };
    var saveState = function (text, cls) { var s = $("[data-save-state]", root); s.textContent = text; s.className = "save-state " + (cls || ""); };
    var flush = function () {
      var ids = Object.keys(st.pending);
      if (!ids.length || st.saving) return Promise.resolve();
      saveState("Saving…");
      st.saving = ids.length;
      return Promise.all(ids.map(function (id) {
        var body = st.pending[id];
        return api("/api/attempts/" + st.attemptId + "/answer", { method: "PUT", body: body }).then(function () {
          if (st.pending[id] === body) delete st.pending[id];
        }).catch(function (e) {
          if (e.status === 409) { delete st.pending[id]; st.timeUp = true; }
          else if (e.status === 400) delete st.pending[id];
          throw e;
        });
      })).then(function () { st.saving = 0; saveState("All answers saved", "is-ok"); if (Object.keys(st.pending).length) flush(); })
        .catch(function (e) {
          st.saving = 0;
          if (st.timeUp) return submit(true);
          saveState(e.status ? e.message : "Offline. Will retry…", "is-warn");
        });
    };

    var tick = function () {
      var left = Math.max(0, Math.round(st.deadline - nowSec()));
      var h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60;
      var t = $("[data-timer]", root);
      t.textContent = (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
      t.classList.toggle("is-low", left <= 300);
      if (left <= 0 && !st.submitting) submit(true);
    };

    var confirmSubmit = function () {
      commitTyped();
      var rows = [], tot = { a: 0, n: 0, r: 0, ar: 0, nv: 0 };
      st.test.sections.forEach(function (sec, si) {
        var c = { a: 0, n: 0, r: 0, ar: 0, nv: 0 }, any = false;
        st.questions.forEach(function (q) {
          if (q.section !== si) return; any = true;
          var s = stateOf(q);
          if (s.answered && s.review) c.ar++; else if (s.answered) c.a++; else if (s.review) c.r++; else if (s.seen) c.n++; else c.nv++;
        });
        if (!any) return;
        Object.keys(c).forEach(function (k) { tot[k] += c[k]; });
        rows.push([sec.name, c]);
      });
      if (rows.length > 1) rows.push(["Total", tot]);
      var t = $("[data-summary]", root); t.innerHTML = "";
      t.append(el("thead", {}, [el("tr", {}, ["Section", "Answered", "Not answered", "Marked for review", "Answered & marked", "Not visited"].map(function (h) { return el("th", { text: h }); }))]));
      t.append(el("tbody", {}, rows.map(function (r) {
        var c = r[1];
        return el("tr", { class: r[0] === "Total" && rows.length > 1 ? "sum-total" : "" }, [el("td", { text: r[0] }), el("td", { text: c.a }), el("td", { text: c.n }), el("td", { text: c.r }), el("td", { text: c.ar }), el("td", { text: c.nv })]);
      })));
      var left = tot.n + tot.r + tot.nv;
      $("[data-confirm-text]", root).textContent = (left ? left + " question" + (left === 1 ? " has" : "s have") + " no answer. " : "Every question has an answer. ") +
        "Answers marked for review still count. You cannot change answers after submitting.";
      $("[data-confirm]", root).showModal();
    };
    var submit = function (auto) {
      if (st.submitting) return;
      st.submitting = true;
      window.removeEventListener("beforeunload", beforeUnload);
      commitTyped();
      stopClock();
      saveState(auto ? "Time is up. Submitting…" : "Submitting…");
      flush().catch(function () {}).then(function () {
        return api("/api/attempts/" + st.attemptId + "/submit", { method: "POST" });
      }).then(function () { location.replace("/result/?attempt=" + st.attemptId); })
        .catch(function (e) { st.submitting = false; saveState(e.message, "is-warn"); });
    };
  }

  // ---------- result ----------
  if (page === "result") {
    var attemptId = param("attempt");
    var fmtAns = function (q, v) {
      if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "Not answered";
      if (q.type === "numerical") return typeof v === "object" ? String(v.value) + (v.tol ? " (±" + v.tol + ")" : "") : String(v);
      return (Array.isArray(v) ? v : [v]).map(function (i) { return String.fromCharCode(65 + Number(i)); }).join(q.type === "single" ? " or " : ", ");
    };
    var table = function (node, heads, rows) {
      node.innerHTML = "";
      node.append(el("thead", {}, [el("tr", {}, heads.map(function (h) { return el("th", { text: h }); }))]));
      node.append(el("tbody", {}, rows.map(function (r) { return el("tr", {}, r.map(function (c) { return el("td", {}, [c]); })); })));
    };

    api("/api/attempts/" + encodeURIComponent(attemptId || "")).then(function (d) {
      show($("[data-loading]", root), false);
      var b = d.breakdown;
      $("[data-series]", root).textContent = d.test.series;
      $("[data-title]", root).textContent = d.test.title;
      document.title = "Result: " + d.test.title + " | TOP Test Series";
      $("[data-score]", root).textContent = d.attempt.score;
      $("[data-max]", root).textContent = "/ " + d.attempt.maxScore;
      var counts = $("[data-counts]", root);
      [["correct", "Correct"], ["partial", "Partly correct"], ["wrong", "Wrong"], ["skipped", "Not answered"]].forEach(function (c) {
        if (c[0] === "partial" && !b.partial) return;
        counts.append(el("li", { class: "c-" + c[0] }, [el("strong", { text: b[c[0]] }), c[1]]));
      });
      var attempted = b.correct + b.wrong + (b.partial || 0);
      counts.append(el("li", {}, [el("strong", { text: pct(b.correct, attempted) + "%" }), "Accuracy"]));

      // Answer-key corrections made after the test (already in the score).
      var changes = d.keyChanges || [], changedQ = {};
      show($("[data-key-notice]", root), changes.length > 0);
      changes.forEach(function (c) {
        changedQ[c.questionId] = c;
        $("[data-key-changes]", root).append(el("li", {}, [el("strong", { text: "Q" + c.number + ": " }), c.text + (c.reason ? " " + c.reason : ""), el("span", { class: "muted small", text: " · " + fmtDate(c.at) })]));
      });
      var myReports = {};
      (d.reports || []).forEach(function (r) { myReports[r.questionId] = r; });
      var reportLine = function (q, label) {
        var r = myReports[q.id], box = el("div", { class: "rq-report" });
        var draw = function () {
          box.innerHTML = "";
          if (!r) { box.append(el("button", { type: "button", class: "link-btn", text: "Report a problem", onclick: function () {
            reportQuestion(root, q.id, label, function (kind) { r = { status: "open", kind: kind }; draw(); });
          } })); return; }
          box.append(el("span", { class: "report-state is-" + r.status, text: r.status === "open" ? "You reported this (" + REPORT_KIND[r.kind].toLowerCase() + "). TOP will reply here."
            : (r.status === "fixed" ? "Your report was accepted: " : "TOP checked your report: ") + r.reply }));
        };
        draw();
        return box;
      };

      var times = d.attempt.times || {}, subjTime = {};
      (d.questions || []).forEach(function (q) { if (times[q.id]) subjTime[q.subject || "General"] = (subjTime[q.subject || "General"] || 0) + times[q.id]; });
      var hasTime = Object.keys(subjTime).length > 0;
      var subj = Object.keys(b.bySubject).map(function (k) {
        var x = b.bySubject[k], row = [el("span", { class: subjClass(k), text: k }), x.score + " / " + x.max, x.correct, x.wrong, x.skipped];
        if (hasTime) row.push(fmtSecs(subjTime[k] || 0));
        row.push(bar(pct(x.score, x.max)));
        return row;
      });
      table($("[data-subjects]", root), ["Subject", "Marks", "Correct", "Wrong", "Not answered"].concat(hasTime ? ["Time spent"] : []).concat(["Score"]), subj);
      var dk = Object.keys(b.byDifficulty || {}).sort();
      show($("[data-diff-wrap]", root), dk.length > 0);
      if (dk.length) table($("[data-diff]", root), ["Level", "Questions", "Correct", "Wrong", "Not answered", "Marks", "Score"], dk.map(function (k) {
        var x = b.byDifficulty[k];
        return [el("span", { class: "level-pill lv-" + k, text: k }), x.total, x.correct, x.wrong, x.skipped, x.score + " / " + x.max, bar(pct(x.score, x.max))];
      }));
      // Topics: grouped by level (needs work open, the rest folded), with subject tabs.
      var tSubj = "All";
      var allTopics = Object.keys(b.byTopic).map(function (k) {
        var parts = k.split(" · "), x = b.byTopic[k];
        return { subject: parts[1] ? parts[0] : "", name: parts[1] || parts[0], x: x, p: pct(x.score, x.max) };
      }).sort(function (u, v) { return u.p - v.p; });
      var tSubjects = [];
      allTopics.forEach(function (t) { if (t.subject && tSubjects.indexOf(t.subject) === -1) tSubjects.push(t.subject); });
      var ORDER = ["Physics", "Chemistry", "Mathematics", "Biology"];
      tSubjects.sort(function (x, y) { var i = ORDER.indexOf(x), j = ORDER.indexOf(y); return (i < 0 ? 9 : i) - (j < 0 ? 9 : j); });
      var tTabs = $("[data-topic-tabs]", root), tBox = $("[data-topics]", root);
      var GROUPS = [["weak", "Needs work", "below 50%"], ["mid", "Getting there", "50–74%"], ["strong", "Strong", "75% and above"]];
      var openState = { weak: true, mid: false, strong: false };
      var drawTopicTable = function () {
        $$("button", tTabs).forEach(function (btn) { btn.classList.toggle("is-on", btn.getAttribute("data-s") === tSubj); });
        var list = allTopics.filter(function (t) { return tSubj === "All" || t.subject === tSubj; });
        tBox.innerHTML = "";
        var anyOpen = false;
        GROUPS.forEach(function (g) {
          var rows = list.filter(function (t) { return level(t.p) === g[0]; });
          if (!rows.length) return;
          var det = el("details", { class: "tgroup lvl-" + g[0], "data-level": g[0] }, [
            el("summary", {}, [el("i", { class: "kd kd-" + g[0] }), el("strong", { text: g[1] }), el("span", { class: "tg-range", text: g[2] }), el("span", { class: "tg-count", text: String(rows.length) })]),
          ]);
          var tbl = el("table", { class: "app-table" });
          table(tbl, ["Topic", "Marks", "Correct", "Score"], rows.map(function (t) {
            return [el("span", {}, [el("strong", { text: t.name }), tSubj === "All" && t.subject ? el("span", { class: subjClass(t.subject) + " tt-subj", text: t.subject }) : null]),
              t.x.score + " / " + t.x.max, t.x.correct + " of " + t.x.total, bar(t.p)];
          }));
          det.append(el("div", { class: "table-wrap" }, [tbl]));
          det.open = !!openState[g[0]];
          if (det.open) anyOpen = true;
          det.addEventListener("toggle", function () { openState[g[0]] = det.open; });
          tBox.append(det);
        });
        // Nothing to fix in this subject: open the first group so the page is never empty.
        if (!anyOpen && tBox.firstChild) tBox.firstChild.open = true;
      };
      ["All"].concat(tSubjects).forEach(function (sj) {
        tTabs.append(el("button", { type: "button", "data-s": sj, text: sj === "All" ? "All subjects" : sj, onclick: function () { tSubj = sj; drawTopicTable(); } }));
      });
      show(tTabs, tSubjects.length > 1);
      drawTopicTable();

      if (d.questions) {
        var list = $("[data-questions]", root);
        d.questions.forEach(function (q, i) {
          var r = q.result.status;
          var body = el("div", { class: "rq-body", text: q.body });
          var li = el("li", { class: "rq rq-" + r, "data-status": r === "partial" ? "wrong" : r }, [
            el("div", { class: "rq-head" }, [el("strong", { text: "Q" + (i + 1) }), el("span", { class: "rq-tag", text: (q.result.bonus ? "Dropped: full marks to all" : { correct: "Correct", wrong: "Wrong", partial: "Partly correct", skipped: "Not answered" }[r]) + " · " + (q.result.marks > 0 ? "+" : "") + q.result.marks }), times[q.id] ? el("span", { class: "rq-time", text: fmtSecs(times[q.id]) }) : null, el("span", { class: "rq-topic", text: q.subject + (q.topic ? " · " + q.topic : "") })]),
            body,
            q.image ? el("img", { class: "q-img", src: q.image, alt: "" }) : null,
            q.options ? el("ol", { class: "rq-opts", type: "A" }, q.options.map(function (o, k) {
              var right = q.answer.indexOf(k) !== -1, mine = (Array.isArray(q.yours) ? q.yours : [q.yours]).indexOf(k) !== -1;
              return el("li", { class: (right ? "is-right" : "") + (mine ? " is-mine" : "") }, [o]);
            })) : null,
            el("p", { class: "rq-ans" }, [el("span", {}, ["Your answer: ", el("strong", { text: fmtAns(q, q.yours) })]), el("span", {}, ["Correct answer: ", el("strong", { text: fmtAns(q, q.answer) })])]),
            q.solution ? el("div", { class: "rq-sol" }, [el("strong", { text: "Solution" }), el("div", { text: q.solution })]) : null,
            changedQ[q.id] ? el("p", { class: "rq-changed", text: "Corrected after the test: " + changedQ[q.id].text }) : null,
            reportLine(q, "Q" + (i + 1)),
          ]);
          list.append(li);
        });
        renderMath(list);
        $$("[data-f]", root).forEach(function (btn) {
          btn.addEventListener("click", function () {
            var f = btn.getAttribute("data-f");
            $$("[data-f]", root).forEach(function (x) { x.classList.toggle("is-on", x === btn); });
            $$(".rq", list).forEach(function (q) { q.hidden = f !== "all" && q.getAttribute("data-status") !== f; });
          });
        });
      } else {
        show($("[data-review-wrap]", root), false); show($("[data-locked]", root), true);
      }
      show($("[data-result]", root), true);
    }).catch(function (e) {
      if (e.status === 401) return toLogin();
      if (e.data && e.data.inProgress) return location.replace("/test/?id=" + e.data.testId);
      show($("[data-loading]", root), false);
      $("[data-error-text]", root).textContent = e.message; show($("[data-error-panel]", root), true);
    });
  }

  // ---------- staff panel ----------
  if (page === "staff") {
    var S = { users: [], series: [], attempts: [], checks: [], reports: [], stats: null };
    var alertEl = $("[data-alert]", root);
    var note = function (msg, bad) { alertEl.textContent = msg; alertEl.classList.toggle("is-bad", !!bad); show(alertEl, true); clearTimeout(note.t); note.t = setTimeout(function () { show(alertEl, false); }, 5000); };
    var act = function (p) { return p.then(function () { return reload(); }).catch(function (e) { note(e.message, true); }); };

    var reload = function () {
      return Promise.all([api("/api/admin/users"), api("/api/admin/series"), api("/api/admin/attempts")]).then(function (r) {
        S.users = r[0].users; S.series = r[1].series; S.checks = r[1].checks || []; S.attempts = r[2].attempts;
        drawStudents(); drawSeries(); drawAttempts();
        return loadReports();
      });
    };

    var tabs = $$("[data-tab]", root);
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        tabs.forEach(function (x) { x.setAttribute("aria-selected", String(x === t)); });
        $$("[data-panel]", root).forEach(function (p) { show(p, p.getAttribute("data-panel") === t.getAttribute("data-tab")); });
      });
    });
    $$("[data-goto]", root).forEach(function (b) {
      b.addEventListener("click", function () { $('[data-tab="' + b.getAttribute("data-goto") + '"]', root).click(); window.scrollTo(0, 0); });
    });

    var drawStudents = function () {
      var only = $("[data-only-pending]", root).checked;
      var pending = S.users.filter(function (u) { return u.status === "pending"; }).length;
      $("[data-pending-count]", root).textContent = pending ? pending : "";
      var rows = S.users.filter(function (u) { return !only || u.status === "pending"; });
      var t = $("[data-students]", root); t.innerHTML = "";
      t.append(el("thead", {}, [el("tr", {}, ["Student", "Class", "Parent", "Status", "Series unlocked", ""].map(function (h) { return el("th", { text: h }); }))]));
      var tb = el("tbody");
      if (!rows.length) tb.append(el("tr", {}, [el("td", { colspan: 6, text: only ? "Nobody is waiting for approval." : "No students yet." })]));
      rows.forEach(function (u) {
        var isAdmin = u.role === "admin";
        var grants = el("div", { class: "grant-list" }, S.series.map(function (s) {
          var on = u.series.indexOf(s.id) !== -1;
          return el("label", { class: "grant" }, [el("input", { type: "checkbox", checked: on, disabled: isAdmin || u.status !== "approved", onchange: function (e) {
            act(api("/api/admin/grants", { method: e.target.checked ? "POST" : "DELETE", body: { userId: u.id, seriesId: s.id } }));
          } }), s.title]);
        }));
        var actions = el("div", { class: "row-actions" });
        if (!isAdmin) {
          if (u.status !== "approved") actions.append(el("button", { type: "button", class: "btn btn-primary btn-sm", text: "Approve", onclick: function () { act(api("/api/admin/users/" + u.id, { method: "PATCH", body: { status: "approved" } })); } }));
          if (u.status !== "blocked") actions.append(el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Block", onclick: function () { if (confirm("Block " + u.email + "? They will be logged out.")) act(api("/api/admin/users/" + u.id, { method: "PATCH", body: { status: "blocked" } })); } }));
          actions.append(el("button", { type: "button", class: "btn btn-danger btn-sm", text: "Delete", onclick: function () { if (confirm("Delete " + u.email + " and all their test results? This cannot be undone.")) act(api("/api/admin/users/" + u.id, { method: "DELETE" })); } }));
        }
        tb.append(el("tr", { class: "st-" + u.status }, [
          el("td", {}, [el("strong", { text: u.name || "(no name yet)" }), el("br"), el("span", { class: "muted", text: u.email }), u.email_verified ? null : el("span", { class: "badge badge-muted", text: "email not confirmed" })]),
          el("td", { text: u.class || "–" }),
          el("td", {}, [el("span", { class: "muted", text: u.parent_email || "–" }), u.parent_consent_at ? el("span", { class: "muted small", text: " · consent " + fmtDate(u.parent_consent_at) }) : null]),
          el("td", {}, [el("span", { class: "badge status-" + u.status, text: isAdmin ? "admin" : u.status })]),
          el("td", {}, [isAdmin ? el("span", { class: "muted", text: "All (admin)" }) : grants]),
          el("td", {}, [actions]),
        ]));
      });
      t.append(tb);
      labelCells(t);
    };
    // Copy each column heading onto its cells, so phones can show the table as cards.
    var labelCells = function (table) {
      var heads = $$("thead th", table).map(function (h) { return h.textContent; });
      $$("tbody tr", table).forEach(function (tr) {
        Array.prototype.forEach.call(tr.children, function (td, i) { if (i && heads[i] && td.colSpan === 1) td.setAttribute("data-label", heads[i]); });
      });
    };
    $("[data-only-pending]", root).addEventListener("change", drawStudents);

    var drawSeries = function () {
      var sel = $("[data-series-select]", root);
      var keep = sel.value;
      sel.innerHTML = "";
      S.series.forEach(function (s) { sel.append(el("option", { value: s.id, text: s.title })); });
      if (keep) sel.value = keep;
      var rsel = $("[data-result-test]", root), rkeep = rsel.value;
      rsel.innerHTML = ""; rsel.append(el("option", { value: "", text: "All tests" }));
      var wrap = $("[data-series-list]", root); wrap.innerHTML = "";
      if (!S.series.length) { wrap.append(el("p", { class: "muted", text: "No test series yet. Open “New test series” above to make the first one." })); $("[data-fold=series]", root).open = true; }
      S.series.forEach(function (s) {
        var rows = s.tests.map(function (t) {
          rsel.append(el("option", { value: t.id, text: s.title + " · " + t.title }));
          var file = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: function (e) {
            var fd = new FormData(); Array.prototype.forEach.call(e.target.files, function (f) { fd.append("files", f); });
            api("/api/admin/tests/" + t.id + "/images", { method: "POST", body: fd }).then(function (r) { note("Uploaded " + r.saved.join(", ")); }).catch(function (er) { note(er.message, true); });
          } });
          return el("tr", {}, [
            el("td", {}, [el("strong", { text: t.title }), t.kind === "chapter" ? el("span", { class: "badge", text: "Chapter test" }) : null, el("br"), el("span", { class: "muted small", text: t.slug + (t.opens_at ? " · opens " + fmtDate(t.opens_at) : "") + (t.closes_at ? " · closes " + fmtDate(t.closes_at) : "") })]),
            el("td", { "data-label": "Length", text: t.question_count + " Q · " + t.duration_min + " min" }),
            el("td", { "data-label": "Attempts", text: t.attempt_count }),
            el("td", { "data-label": "Students" }, [el("label", { class: "switch" }, [el("input", { type: "checkbox", checked: !!t.published, onchange: function (e) {
                if (e.target.checked && t.missing) { e.target.checked = false; openChecklist(t); return; }
                act(api("/api/admin/tests/" + t.id, { method: "PATCH", body: { published: e.target.checked } }));
              } }), "Visible to students"]),
              el("button", { type: "button", class: "check-btn" + (t.missing ? "" : " is-done"), onclick: function () { openChecklist(t); },
                text: t.missing ? "Checklist: " + (S.checks.length + 3 - t.missing) + " of " + (S.checks.length + 3) + " done" : "Checked, signed off by " + t.checklist.by }),
              t.open_reports ? el("button", { type: "button", class: "report-btn", text: t.open_reports + " student report" + (t.open_reports === 1 ? "" : "s"), onclick: function () { $('[data-tab="reports"]', root).click(); } }) : null]),
            el("td", { "data-label": "Answers" }, [el("label", { class: "switch" }, [el("input", { type: "checkbox", checked: !!t.answers_released, onchange: function (e) { act(api("/api/admin/tests/" + t.id, { method: "PATCH", body: { answersReleased: e.target.checked } })); } }), "Show answers after submit"])]),
            el("td", {}, [el("div", { class: "row-actions" }, [
              el("a", { class: "btn btn-outline btn-sm", href: "/test/?id=" + t.id, target: "_blank", text: "Preview" }),
              el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Add images", onclick: function () { file.click(); } }), file,
              t.attempt_count ? null : el("button", { type: "button", class: "btn btn-danger btn-sm", text: "Delete", onclick: function () { if (confirm("Delete " + t.title + "?")) act(api("/api/admin/tests/" + t.id, { method: "DELETE" })); } }),
            ])]),
          ]);
        });
        var granted = S.users.filter(function (u) { return u.series.indexOf(s.id) !== -1; }).length;
        wrap.append(el("section", { class: "series-card" }, [
          el("div", { class: "series-head" }, [el("h2", { text: s.title }), el("span", { class: "badge", text: s.exam.replace("_", " ") }), el("span", { class: "muted small", text: granted + " student" + (granted === 1 ? "" : "s") + " unlocked" })]),
          rows.length ? el("div", { class: "table-wrap" }, [el("table", { class: "app-table series-table" }, [
            el("thead", {}, [el("tr", {}, ["Test", "Length", "Attempts", "Students", "Answers", ""].map(function (h) { return el("th", { text: h }); }))]),
            el("tbody", {}, rows),
          ])]) : el("p", { class: "muted", text: "No tests yet. Make one from the bank above, or upload a question sheet that has a Test sheet." }),
        ]));
      });
      if (rkeep) rsel.value = rkeep;
      ["[data-series-select-bank]", "[data-series-select-build]"].forEach(function (q) {
        var sl = $(q, root), k = sl.value; sl.innerHTML = "";
        S.series.forEach(function (x) { sl.append(el("option", { value: x.id, text: x.title + " (" + x.exam.replace("_", " ") + ")" })); });
        if (k) sl.value = k;
      });
      if (typeof bankSeriesChanged === "function") bankSeriesChanged();
    };

    var drawAttempts = function () {
      var only = $("[data-result-test]", root).value;
      var rows = S.attempts.filter(function (a) { return !only || String(a.test_id) === only; });
      var t = $("[data-attempts]", root); t.innerHTML = "";
      t.append(el("thead", {}, [el("tr", {}, ["Student", "Test", "Started", "Score", ""].map(function (h) { return el("th", { text: h }); }))]));
      var tb = el("tbody");
      if (!rows.length) tb.append(el("tr", {}, [el("td", { colspan: 5, text: "No attempts yet." })]));
      rows.forEach(function (a) {
        tb.append(el("tr", {}, [
          el("td", {}, [el("strong", { text: a.name }), el("br"), el("span", { class: "muted small", text: a.email + " · " + (a.class || "") })]),
          el("td", { text: a.test_title }),
          el("td", { text: fmtDate(a.started_at) }),
          el("td", {}, [a.submitted_at ? el("a", { href: "/result/?attempt=" + a.id, text: a.score + " / " + a.max_score }) : el("span", { class: "badge badge-muted", text: "in progress" })]),
          el("td", {}, [el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Reset", onclick: function () { if (confirm("Delete this attempt so " + a.name + " can take the test again?")) act(api("/api/admin/attempts/" + a.id, { method: "DELETE" })); } })]),
        ]));
      });
      t.append(tb);
      labelCells(t);
    };
    $("[data-result-test]", root).addEventListener("change", function () { drawAttempts(); loadStats(); });

    // ---------- Release checklist (lib/checklist.js) ----------
    var openChecklist = function (t) {
      var d = $("[data-check-dialog]"), f = $("[data-check-form]", d), c = t.checklist || {};
      setError(f, null);
      $("[data-check-title]", d).textContent = t.title;
      var box = $("[data-check-items]", d); box.innerHTML = "";
      S.checks.forEach(function (k) { box.append(el("label", { class: "check-field" }, [el("input", { type: "checkbox", name: k[0], checked: !!c[k[0]] }), el("span", { text: k[1] })])); });
      f.elements.target.value = c.target || ""; f.elements.graded.value = c.graded || ""; f.elements.by.value = c.by || "";
      var lv = $("[data-check-levels]", d);
      lv.textContent = c.at ? "Last saved " + fmtDate(c.at) + "." : "";
      api("/api/admin/tests/" + t.id + "/stats").then(function (st) {
        var tagged = st.items.filter(function (i) { return i.difficulty; });
        if (!tagged.length) return;
        var avg = tagged.reduce(function (a, i) { return a + i.difficulty; }, 0) / tagged.length;
        lv.textContent = "Questions tagged with a level: " + tagged.length + " of " + st.items.length + ", average " + (Math.round(avg * 10) / 10) + ". " + lv.textContent;
      }).catch(function () {});
      $("[data-close]", d).onclick = function () { d.close(); };
      f.onsubmit = function (e) {
        e.preventDefault();
        var publish = !!(e.submitter && e.submitter.value === "publish");
        var body = { checklist: formData(f) };
        if (publish) body.published = true;
        setError(f, null); busy(f, true);
        api("/api/admin/tests/" + t.id, { method: "PATCH", body: body }).then(function () {
          d.close(); note(publish ? t.title + " is now visible to students." : "Checklist saved."); return reload();
        }).catch(function (err) {
          var m = err.data && err.data.missing;
          setError(f, { message: err.message + (m && m.length ? " Still needed: " + m.join("; ") + "." : "") });
        }).then(function () { busy(f, false); });
      };
      d.showModal();
    };

    // ---------- Fix the answer key: PATCH /api/admin/questions/<id>, then re-mark in batches ----------
    var KEY_LETTERS = "ABCDEFGHIJ";
    var openKeyFix = function (qid) {
      return api("/api/admin/questions/" + qid).then(function (d) {
        var q = d.question, dlg = $("[data-key-dialog]"), f = $("[data-key-form]", dlg);
        f.reset(); setError(f, null);
        $("[data-key-where]", dlg).textContent = q.testTitle + " · Q" + q.number + " · " + (q.subject || "") + (q.chapter ? " · " + q.chapter : "") + " · key now: " + q.keyText + (q.bonus ? " (dropped)" : "");
        var body = $("[data-key-body]", dlg); body.textContent = q.body;
        var ob = $("[data-key-options]", dlg); ob.innerHTML = "";
        show(ob, !!q.options); show($("[data-key-num]", dlg), !q.options);
        if (q.options) {
          ob.append(el("p", { class: "field-label", text: q.type === "single" ? "Correct option (tick two or more to accept any of them)" : "Correct options (a student must choose all of them)" }));
          q.options.forEach(function (o, i) {
            ob.append(el("label", { class: "check-field key-opt" }, [el("input", { type: "checkbox", name: "opt", value: String(i), checked: q.answer.indexOf(i) !== -1 }), el("span", {}, [el("strong", { text: KEY_LETTERS[i] + ". " }), o])]));
          });
        } else { f.elements.value.value = q.answer.value; f.elements.tol.value = q.answer.tol || 0; }
        f.elements.marksCorrect.value = q.marksCorrect; f.elements.marksWrong.value = q.marksWrong;
        f.elements.bonus.checked = q.bonus;
        show($("[data-key-bank]", dlg), !!q.bankId);
        renderMath(body); renderMath(ob);
        var hist = $("[data-key-history]", dlg); hist.innerHTML = "";
        if (d.reports.length) hist.append(el("div", { class: "key-hist" }, [el("strong", { text: "Student reports" }), el("ul", {}, d.reports.map(function (r) {
          return el("li", { text: r.name + ": " + REPORT_KIND[r.kind] + (r.message ? ". " + r.message : "") + (r.status === "open" ? "" : " (answered)") });
        }))]));
        if (d.changes.length) hist.append(el("div", { class: "key-hist" }, [el("strong", { text: "Earlier corrections" }), el("ul", {}, d.changes.map(function (c) {
          return el("li", { text: fmtDate(c.changed_at) + ": " + c.reason });
        }))]));
        var impact = $("[data-key-impact]", dlg);
        impact.textContent = d.submitted ? d.submitted + " submitted attempt" + (d.submitted === 1 ? "" : "s") + " will be re-marked, and open reports on this question will be answered with your reason." : "Nobody has submitted this test yet.";
        $("[data-close]", dlg).onclick = function () { dlg.close(); };
        f.onsubmit = function (e) {
          e.preventDefault();
          var b = { reason: f.elements.reason.value, bonus: f.elements.bonus.checked, marksCorrect: f.elements.marksCorrect.value, marksWrong: f.elements.marksWrong.value, updateBank: f.elements.updateBank.checked };
          b.answer = q.options ? $$("input[name=opt]:checked", f).map(function (x) { return Number(x.value); }) : { value: f.elements.value.value, tol: f.elements.tol.value };
          setError(f, null); busy(f, true);
          var total = 0;
          var more = function (r) {
            total += r.rescored;
            if (!r.left) return total;
            impact.textContent = "Re-marking… " + r.left + " left";
            return api("/api/admin/tests/" + q.testId + "/rescore", { method: "POST" }).then(more);
          };
          api("/api/admin/questions/" + q.id, { method: "PATCH", body: b }).then(more).then(function (n) {
            dlg.close(); note("Key corrected. " + n + " attempt" + (n === 1 ? "" : "s") + " re-marked.");
            return reload().then(loadStats);
          }).catch(function (err) { setError(f, err); }).then(function () { busy(f, false); });
        };
        dlg.showModal();
      }).catch(function (e) { note(e.message, true); });
    };

    // ---------- Student reports ----------
    var loadReports = function () {
      var all = $("[data-reports-all]", root).checked;
      return api("/api/admin/reports" + (all ? "?status=all" : "")).then(function (d) { S.reports = d.reports; drawReports(); });
    };
    var ago = function (sec) { var days = Math.floor((Date.now() / 1000 - sec) / 86400); return days < 1 ? "today" : days === 1 ? "1 day ago" : days + " days ago"; };
    var drawReports = function () {
      var open = S.reports.filter(function (r) { return r.status === "open"; });
      $("[data-report-count]", root).textContent = open.length ? open.length : "";
      var wrap = $("[data-reports]", root); wrap.innerHTML = "";
      if (!S.reports.length) { wrap.append(el("p", { class: "muted", text: "No reports waiting. Students' reports on questions appear here." })); return; }
      var groups = [], byQ = {};
      S.reports.forEach(function (r) { if (!byQ[r.question_id]) { byQ[r.question_id] = []; groups.push(byQ[r.question_id]); } byQ[r.question_id].push(r); });
      groups.forEach(function (g) {
        var r0 = g[0], waiting = g.filter(function (r) { return r.status === "open"; });
        var reply = el("form", { class: "report-reply", hidden: true }, [
          el("textarea", { name: "reply", rows: 2, maxlength: 300, placeholder: "The key is right: (explain briefly, students see this)" }),
          el("p", { class: "form-error", "data-error": "", hidden: true }),
          el("button", { type: "submit", class: "btn btn-primary btn-sm", text: "Send reply to " + waiting.length + " student" + (waiting.length === 1 ? "" : "s") }),
        ]);
        onSubmit(reply, function () {
          return api("/api/admin/reports", { method: "POST", body: { questionId: r0.question_id, status: "no_change", reply: reply.elements.reply.value } })
            .then(function () { note("Reply sent."); return reload(); });
        });
        var card = el("section", { class: "series-card report-card" + (waiting.length ? "" : " is-answered") }, [
          el("div", { class: "series-head" }, [el("h2", { text: r0.test_title + " · Q" + r0.number }), el("span", { class: "badge", text: "Key: " + r0.keyText + (r0.bonus ? " (dropped)" : "") }),
            el("span", { class: "muted small", text: waiting.length ? waiting.length + " waiting, oldest " + ago(Math.min.apply(null, waiting.map(function (r) { return r.created_at; }))) : "answered" })]),
          el("p", { class: "report-q", text: r0.body }),
          el("ul", { class: "report-list" }, g.map(function (r) {
            return el("li", {}, [el("strong", { text: r.name }), " · " + REPORT_KIND[r.kind] + (r.message ? ": " + r.message : ""), el("span", { class: "muted small", text: " · " + ago(r.created_at) }),
              r.status === "open" ? null : el("div", { class: "report-state is-" + r.status, text: (r.status === "fixed" ? "Key corrected: " : "Key kept: ") + r.reply })]);
          })),
          waiting.length ? el("div", { class: "row-actions" }, [
            el("button", { type: "button", class: "btn btn-primary btn-sm", text: "Fix the key…", onclick: function () { openKeyFix(r0.question_id); } }),
            el("button", { type: "button", class: "btn btn-outline btn-sm", text: "The key is right", onclick: function () { reply.hidden = false; reply.elements.reply.focus(); } }),
          ]) : null,
          reply,
        ]);
        wrap.append(card);
      });
      renderMath(wrap);
    };
    $("[data-reports-all]", root).addEventListener("change", loadReports);

    // ---------- Question analysis for one test (lib/item-stats.js) ----------
    var loadStats = function () {
      var id = $("[data-result-test]", root).value;
      var tbl = $("[data-stats-table]", root); tbl.innerHTML = "";
      show($("[data-stats-hint]", root), !id); show($("[data-stats-filter]", root), false);
      $("[data-stats-summary]", root).textContent = "";
      if (!id) { S.stats = null; return Promise.resolve(); }
      return api("/api/admin/tests/" + id + "/stats").then(function (d) { S.stats = d; drawStats(); }).catch(function (e) { note(e.message, true); });
    };
    var drawStats = function () {
      var d = S.stats, tbl = $("[data-stats-table]", root); tbl.innerHTML = "";
      $("[data-stats-summary]", root).textContent = d.n + " student" + (d.n === 1 ? "" : "s") + " submitted" +
        (d.n < d.minForFlags ? " · flags start at " + d.minForFlags + " students" : " · " + d.flagged + " question" + (d.flagged === 1 ? "" : "s") + " flagged");
      show($("[data-stats-filter]", root), d.flagged > 0);
      var onlyFlagged = $("[data-stats-flagged]", root).checked;
      var hasGroups = d.items.some(function (i) { return i.top !== null; });
      tbl.append(el("thead", {}, [el("tr", {}, ["Q", "Question", "Key", "Level", "Right", "Left out", "Answers given", "Avg time"].concat(hasGroups ? ["Top ⅓ / bottom ⅓"] : []).concat(["Check", ""]).map(function (h) { return el("th", { text: h }); }))]));
      var tb = el("tbody");
      d.items.forEach(function (it) {
        if (onlyFlagged && !it.flags.length && !it.openReports) return;
        var given = it.picks ? it.picks.map(function (n, i) { return el("span", { class: "pick" + (it.answer.indexOf(i) !== -1 ? " is-key" : ""), text: KEY_LETTERS[i] + " " + n }); })
          : (it.commonValues || []).map(function (v) { return el("span", { class: "pick", text: v.value + " ×" + v.count }); });
        var checks = it.flags.map(function (f) { return el("li", { class: "flag flag-" + f.code, text: f.text }); });
        if (it.openReports) checks.push(el("li", { class: "flag flag-report", text: it.openReports + " open report" + (it.openReports === 1 ? "" : "s") }));
        if (it.corrections) checks.push(el("li", { class: "flag flag-fixed", text: "Key corrected" + (it.corrections > 1 ? " ×" + it.corrections : "") }));
        if (it.bonus) checks.push(el("li", { class: "flag flag-fixed", text: "Dropped: full marks to all" }));
        tb.append(el("tr", { class: it.flags.length ? "is-flagged" : "" }, [
          el("td", { text: "Q" + it.number }),
          el("td", { class: "stats-q" }, [el("span", { class: "muted small", text: [it.subject, it.chapter || it.topic].filter(Boolean).join(" · ") }), el("div", { text: it.body })]),
          el("td", { text: it.keyText }),
          el("td", { class: "nowrap", title: "Tagged level → level the results suggest" }, it.difficulty
            ? [el("span", { class: "level-pill lv-" + it.difficulty, text: String(it.difficulty) }), it.resultLevel ? el("span", { class: "muted small", text: " → " + it.resultLevel }) : null]
            : [el("span", { class: "muted small", text: it.resultLevel ? "untagged, ≈" + it.resultLevel : "–" })]),
          el("td", { text: it.n ? it.pctCorrect + "%" : "–" }),
          el("td", { text: it.n ? it.pctSkipped + "%" : "–" }),
          el("td", { class: "picks" }, given.length ? given : ["–"]),
          el("td", { class: "nowrap", text: it.avgSecs ? fmtSecs(it.avgSecs) : "–" }),
        ].concat(hasGroups ? [el("td", { class: "nowrap", text: it.top === null ? "–" : it.top + "% / " + it.bottom + "%" })] : []).concat([
          el("td", {}, checks.length ? [el("ul", { class: "flags" }, checks)] : ["–"]),
          el("td", {}, [el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Fix key", onclick: function () { openKeyFix(it.id); } })]),
        ])));
      });
      tbl.append(tb);
      renderMath(tbl);
    };
    $("[data-stats-flagged]", root).addEventListener("change", drawStats);
    $("[data-export]", root).addEventListener("click", function () {
      var only = $("[data-result-test]", root).value;
      var q = function (v) { v = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var lines = [["Name", "Email", "Class", "Test", "Started", "Submitted", "Score", "Max"].join(",")];
      S.attempts.filter(function (a) { return !only || String(a.test_id) === only; }).forEach(function (a) {
        lines.push([a.name, a.email, a.class, a.test_title, fmtDate(a.started_at), fmtDate(a.submitted_at), a.score, a.max_score].map(q).join(","));
      });
      var link = el("a", { href: URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })), download: "top-results.csv" });
      document.body.append(link); link.click(); link.remove();
    });

    // ---------- Question bank ----------
    var EXAM_NAME = { JEE_MAIN: "JEE Main", JEE_ADV: "JEE Advanced", NEET: "NEET", CBSE: "CBSE", ISC: "ISC", ICSE: "ICSE" };
    var SERIES_EXAMS = { JEE_MAIN: ["JEE_MAIN"], JEE_ADV: ["JEE_ADV", "JEE_MAIN"], NEET: ["NEET"], BOARDS: ["CBSE", "ISC", "ICSE"] };
    var LETTERS = "ABCDE";
    var B = { facets: [], offset: 0, rows: [] };
    var answerText = function (q) {
      if (q.type === "numerical") return q.answer.value + (q.answer.tol ? " ± " + q.answer.tol : "");
      return q.answer.map(function (i) { return LETTERS[i]; }).join(", ");
    };
    var cut = function (t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
    var fillSelect = function (sel, values, first, keep) {
      var k = keep === undefined ? sel.value : keep;
      sel.innerHTML = ""; sel.append(el("option", { value: "", text: first }));
      values.forEach(function (v) { sel.append(el("option", { value: v[0], text: v[1] })); });
      sel.value = values.some(function (v) { return String(v[0]) === String(k); }) ? k : "";
    };
    var uniq = function (arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }); };

    // Browse
    var bf = $("[data-bank-filters]", root);
    var bankQuery = function () {
      var d = formData(bf), qs = Object.keys(d).filter(function (k) { return d[k]; }).map(function (k) { return k + "=" + encodeURIComponent(d[k]); });
      return qs.join("&");
    };
    var drawFilters = function () {
      var f = formData(bf), fa = B.facets;
      fillSelect(bf.elements.exam, uniq(fa.map(function (x) { return x.exam; })).map(function (e) { return [e, EXAM_NAME[e] || e]; }), "All exams");
      var narrowed = fa.filter(function (x) { return (!f.exam || x.exam === f.exam) && (!f.class || x.class === f.class); });
      fillSelect(bf.elements.subject, uniq(narrowed.map(function (x) { return x.subject; })).map(function (v) { return [v, v]; }), "All subjects");
      fillSelect(bf.elements.chapter, uniq(narrowed.filter(function (x) { return !f.subject || x.subject === f.subject; }).map(function (x) { return x.chapter; })).map(function (v) { return [v, v]; }), "All chapters");
    };
    var loadBank = function (more) {
      B.offset = more ? B.offset + 50 : 0;
      return api("/api/admin/bank?" + bankQuery() + "&offset=" + B.offset).then(function (d) {
        B.facets = d.facets; B.rows = more ? B.rows.concat(d.questions) : d.questions;
        drawFilters(); drawBankTable(d); drawBuildChoices();
      });
    };
    var drawBankTable = function (d) {
      var by = d.byDifficulty || {};
      $("[data-bank-total]", root).textContent = d.total + " question" + (d.total === 1 ? "" : "s") + (d.total ? " · by difficulty: " + [1, 2, 3, 4, 5].map(function (n) { return n + ": " + (by[n] || 0); }).join(", ") : "");
      var t = $("[data-bank-table]", root); t.innerHTML = "";
      t.append(el("thead", {}, [el("tr", {}, ["Question", "Exam · class", "Chapter · topic", "Level", "Answer", "Used", ""].map(function (h) { return el("th", { text: h }); }))]));
      var tb = el("tbody");
      if (!B.rows.length) tb.append(el("tr", {}, [el("td", { colspan: 7, text: d.total === 0 && !bankQuery() ? "The bank is empty. Upload a question sheet above." : "No questions match these filters." })]));
      B.rows.forEach(function (q) {
        tb.append(el("tr", {}, [
          el("td", { class: "bank-q" }, [el("div", { class: "bank-body", text: cut(q.body, 220) }), el("span", { class: "muted small", text: (q.ext_id ? q.ext_id + " · " : "") + { single: "Single", multi: "Multiple", numerical: "Numerical" }[q.type] + (q.image ? " · picture " + q.image : "") + (q.source ? " · " + q.source : "") })]),
          el("td", { text: (EXAM_NAME[q.exam] || q.exam) + " · " + q.class }),
          el("td", {}, [el("span", { class: subjClass(q.subject), text: q.subject }), el("br"), el("span", { text: q.chapter }), q.topic ? el("span", { class: "muted small", text: " · " + q.topic }) : null]),
          el("td", {}, [el("span", { class: "level-pill lv-" + q.difficulty, text: String(q.difficulty) })]),
          el("td", { text: answerText(q) }),
          el("td", { title: q.used_in || "", text: q.used ? q.used + "×" : "–" }),
          el("td", {}, [el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Delete", onclick: function () {
            if (confirm("Delete this question from the bank? Tests already made from it keep their copy.")) api("/api/admin/bank/" + q.id, { method: "DELETE" }).then(function () { return loadBank(); }).catch(function (e) { note(e.message, true); });
          } })]),
        ]));
      });
      t.append(tb);
      renderMath(t);
      show($("[data-bank-more]", root), B.rows.length < d.total);
    };
    bf.addEventListener("submit", function (e) { e.preventDefault(); });
    var filterTimer;
    bf.addEventListener("change", function () { loadBank().catch(function (e) { note(e.message, true); }); });
    bf.elements.q.addEventListener("input", function () { clearTimeout(filterTimer); filterTimer = setTimeout(function () { loadBank().catch(function () {}); }, 300); });
    $("[data-bank-more]", root).addEventListener("click", function () { loadBank(true); });

    // Upload: check (dry run), then save; then pictures.
    var up = $("[data-bank-upload]", root), report = $("[data-bank-report]", root);
    var sheet = null;
    var readSheet = function (file) {
      return Promise.all([import("/assets/js/xlsx-read.mjs"), file.arrayBuffer()]).then(function (r) { return r[0].readXlsx(r[1]); }).then(function (book) {
        var qName = book.sheets.filter(function (n) { return /question/i.test(n); })[0] || book.sheets[0];
        var tName = book.sheets.filter(function (n) { return /^\s*test\s*$/i.test(n); })[0];
        return Promise.all([book.rows(qName), tName ? book.cells(tName) : null]).then(function (x) {
          var testCells = x[1] && x[1].some(function (r) { return r && /title/i.test(r[0] || "") && r[1]; }) ? x[1] : null;
          return { rows: x[0] || [], testCells: testCells, name: file.name };
        });
      });
    };
    up.elements.file.addEventListener("change", function () {
      sheet = null; report.innerHTML = ""; show($("[data-bank-series-field]", root), false);
      $("[data-bank-check]", root).textContent = "Check sheet";
      var f = up.elements.file.files[0]; if (!f) return;
      readSheet(f).then(function (s) { sheet = s; show($("[data-bank-series-field]", root), !!s.testCells); })
        .catch(function (e) { setError(up, new Error("Couldn't read that file: " + e.message)); });
    });
    var showErrors = function (errs, count) {
      report.innerHTML = "";
      report.append(el("p", { class: "bank-bad", text: errs.length + " thing" + (errs.length === 1 ? "" : "s") + " to fix in " + count + " question" + (count === 1 ? "" : "s") + ". Nothing was saved." }));
      var t = el("table", { class: "app-table bank-errors" }, [el("thead", {}, [el("tr", {}, ["Row", "Column", "Problem"].map(function (h) { return el("th", { text: h }); }))]),
        el("tbody", {}, errs.slice(0, 200).map(function (e) { return el("tr", {}, [el("td", { text: e.row ? String(e.row) : (e.sheet || "–") }), el("td", { text: e.column || "–" }), el("td", { text: e.message })]); }))]);
      report.append(el("div", { class: "table-wrap" }, [t]));
    };
    var pictures = function (images) {
      if (!images || !images.length) return;
      var names = uniq(images.map(function (x) { return x.image; }));
      var ids = images.map(function (x) { return x.id; });
      var status = el("p", { class: "muted small", text: names.length + " picture" + (names.length === 1 ? "" : "s") + " named in the sheet: " + cut(names.join(", "), 200) });
      var pick = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: function (e) {
        var fd = new FormData(); fd.append("ids", JSON.stringify(ids));
        Array.prototype.forEach.call(e.target.files, function (f) { fd.append("files", f); });
        api("/api/admin/bank/images", { method: "POST", body: fd }).then(function (r) {
          status.textContent = "Uploaded " + r.saved.length + "." + (r.missing.length ? " Still missing: " + r.missing.join(", ") + "." : " All pictures are in.") + (r.unmatched.length ? " Not in the sheet (skipped): " + r.unmatched.join(", ") + "." : "");
        }).catch(function (er) { status.textContent = er.message; });
      } });
      report.append(el("div", { class: "bank-pics" }, [status, el("button", { type: "button", class: "btn btn-outline btn-sm", text: "Upload the pictures", onclick: function () { pick.click(); } }), pick]));
    };
    onSubmit(up, function () {
      if (!sheet) throw new Error("Choose a question sheet (.xlsx) first.");
      var body = { rows: sheet.rows, testCells: sheet.testCells, seriesId: sheet.testCells ? Number(up.elements.seriesId.value) : null };
      var confirmed = up.getAttribute("data-ready") === "1";
      return api("/api/admin/bank/import", { method: "POST", body: Object.assign({ dryRun: !confirmed }, body) }).then(function (r) {
        if (!confirmed) {
          report.innerHTML = "";
          var s = r.summary;
          report.append(el("p", { class: "bank-good", text: "All " + s.total + " questions look right: " + s.added + " new" + (s.updates ? ", " + s.updates + " already in the bank (will be updated)" : "") + "." + (r.test ? " A test “" + r.test.title + "” (" + r.test.duration_min + " min) will be created, hidden until you publish it." : "") }));
          up.setAttribute("data-ready", "1");
          $("[data-bank-check]", root).textContent = "Save " + s.total + " question" + (s.total === 1 ? "" : "s") + (r.test ? " and create the test" : "");
          return;
        }
        up.removeAttribute("data-ready"); $("[data-bank-check]", root).textContent = "Check sheet";
        report.innerHTML = "";
        report.append(el("p", { class: "bank-good", text: "Saved " + r.summary.total + " question" + (r.summary.total === 1 ? "" : "s") + " to the bank." + (r.test ? " Test “" + r.test.slug + "” created in " + r.test.series + " (hidden until its checklist is done and you make it visible on the Tests tab)." : "") }));
        pictures(r.images);
        up.elements.file.value = ""; sheet = null; show($("[data-bank-series-field]", root), false);
        return Promise.all([loadBank(), reload()]);
      }).catch(function (e) {
        up.removeAttribute("data-ready"); $("[data-bank-check]", root).textContent = "Check sheet";
        if (e.data && e.data.errors) { showErrors(e.data.errors, e.data.count || 0); return; }
        throw e;
      });
    });

    // Build a test
    var bd = $("[data-bank-build]", root), picked = [];
    var bankSeriesChanged = function () {
      var s = S.series.filter(function (x) { return String(x.id) === bd.elements.seriesId.value; })[0];
      var exams = s ? (SERIES_EXAMS[s.exam] || Object.keys(EXAM_NAME)) : Object.keys(EXAM_NAME);
      var keep = bd.elements.exam.value;
      bd.elements.exam.innerHTML = "";
      exams.forEach(function (e) { bd.elements.exam.append(el("option", { value: e, text: EXAM_NAME[e] })); });
      if (exams.indexOf(keep) !== -1) bd.elements.exam.value = keep;
      drawBuildChoices();
    };
    var drawBuildChoices = function () {
      var f = formData(bd);
      var fa = B.facets.filter(function (x) { return x.exam === f.exam && (!f.class || x.class === f.class); });
      fillSelect(bd.elements.subject, uniq(fa.map(function (x) { return x.subject; })).map(function (v) { return [v, v]; }), "All subjects");
      var chs = {}; fa.filter(function (x) { return !bd.elements.subject.value || x.subject === bd.elements.subject.value; }).forEach(function (x) { chs[x.chapter] = (chs[x.chapter] || 0) + x.n; });
      var box = $("[data-build-chapters]", root), ticked = $$("input:checked", box).map(function (i) { return i.value; });
      box.innerHTML = "";
      var names = Object.keys(chs).sort();
      if (!names.length) box.append(el("p", { class: "muted small", text: "No questions for this exam and class yet." }));
      names.forEach(function (c) { box.append(el("label", { class: "chip-check" }, [el("input", { type: "checkbox", value: c, checked: ticked.indexOf(c) !== -1 }), c + " (" + chs[c] + ")"])); });
      var total = names.reduce(function (a, c) { return a + chs[c]; }, 0);
      $("[data-build-available]", root).textContent = total ? total + " matching question" + (total === 1 ? "" : "s") + " in the bank." : "";
    };
    bd.elements.seriesId.addEventListener("change", bankSeriesChanged);
    ["exam", "class", "subject"].forEach(function (n) { bd.elements[n].addEventListener("change", drawBuildChoices); });
    var drawPicked = function () {
      var box = $("[data-build-picked]", root); box.innerHTML = "";
      show($("[data-build-final]", root), picked.length > 0);
      if (!picked.length) return;
      var byD = [0, 0, 0, 0, 0]; picked.forEach(function (q) { byD[q.difficulty - 1]++; });
      box.append(el("p", { class: "bank-good", text: picked.length + " questions picked · levels 1–5: " + byD.join(" / ") }));
      box.append(el("ol", { class: "picked-list" }, picked.map(function (q, i) {
        return el("li", {}, [el("span", { class: "level-pill lv-" + q.difficulty, text: String(q.difficulty) }), el("span", { class: "picked-body", text: cut(q.body, 140) }),
          el("span", { class: "muted small", text: q.chapter }),
          el("button", { type: "button", class: "btn-link", text: "Remove", onclick: function () { picked.splice(i, 1); drawPicked(); } })]);
      })));
      renderMath(box);
      if (!bd.elements.title.value) {
        var chs = $$("[data-build-chapters] input:checked", root).map(function (x) { return x.value; });
        bd.elements.title.value = chs.length === 1 ? chs[0] + ": chapter test" : "";
      }
    };
    $("[data-build-pick]", root).addEventListener("click", function () {
      var f = formData(bd), counts = {};
      [1, 2, 3, 4, 5].forEach(function (n) { counts[n] = Number(f["d" + n]) || 0; });
      if (!Object.keys(counts).some(function (k) { return counts[k]; })) { setError(bd, new Error("Say how many questions you want at one or more difficulty levels.")); return; }
      setError(bd, null);
      var chapters = $$("[data-build-chapters] input:checked", root).map(function (i) { return i.value; });
      api("/api/admin/bank/pick", { method: "POST", body: { seriesId: Number(f.seriesId), exam: f.exam, class: f.class, subject: f.subject, chapters: chapters, counts: counts } }).then(function (r) {
        if (!r.ids.length) { setError(bd, new Error("No questions match. Try fewer filters.")); picked = []; drawPicked(); return; }
        // Fetch the picked questions' details in one go from the list endpoint (by exam), then keep the picked order.
        var chunks = []; for (var i = 0; i < r.ids.length; i += 90) chunks.push(r.ids.slice(i, i + 90));
        return Promise.all(chunks.map(function (c) { return api("/api/admin/bank?ids=" + c.join(",")); })).then(function (all) {
          var byId = {}; all.forEach(function (d) { d.questions.forEach(function (q) { byId[q.id] = q; }); });
          picked = r.ids.map(function (id) { return byId[id]; }).filter(Boolean);
          drawPicked();
          if (r.short.length) setError(bd, new Error("Not enough questions at " + r.short.map(function (x) { return "level " + x.difficulty + " (" + x.found + " of " + x.wanted + ")"; }).join(", ") + "."));
        });
      }).catch(function (e) { setError(bd, e); });
    });
    onSubmit(bd, function () {
      var f = formData(bd);
      if (!picked.length) throw new Error("Pick questions first.");
      return api("/api/admin/bank/build", { method: "POST", body: { seriesId: Number(f.seriesId), title: f.title, duration_min: Number(f.duration), kind: f.kind, ids: picked.map(function (q) { return q.id; }) } }).then(function (r) {
        note("Created “" + f.title + "” with " + r.questions + " questions in " + r.series + ". It is in the list below: finish its checklist to make it visible.");
        picked = []; drawPicked(); bd.elements.title.value = "";
        return Promise.all([reload(), loadBank()]);
      });
    });

    var ns = $("[data-new-series]", root), slugTouched = false;
    ns.elements.slug.addEventListener("input", function () { slugTouched = !!ns.elements.slug.value; });
    ns.elements.title.addEventListener("input", function () {
      if (!slugTouched) ns.elements.slug.value = ns.elements.title.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    });
    onSubmit(ns, function () {
      return api("/api/admin/series", { method: "POST", body: formData(ns) }).then(function () { ns.reset(); slugTouched = false; note("Series created. Add tests to it, then unlock it for students on the Students tab."); return reload(); });
    });
    var imp = $("[data-import]", root);
    onSubmit(imp, function () {
      var file = imp.elements.file.files[0];
      if (!file) throw new Error("Choose a test file first.");
      return file.text().then(function (txt) {
        var test; try { test = JSON.parse(txt); } catch (_) { throw new Error("That file is not valid JSON."); }
        return api("/api/admin/tests", { method: "POST", body: { seriesId: Number(imp.elements.seriesId.value), test: test, replace: imp.elements.replace.checked } });
      }).then(function (r) { imp.reset(); note("Imported " + r.questions + " questions. Publish the test when you are ready."); return reload(); });
    });

    api("/api/auth/me").then(function (d) {
      if (!d.user) return toLogin();
      if (d.user.role !== "admin") { location.replace("/account/"); return; }
      return reload().then(function () {
        loadBank().catch(function (e) { note(e.message, true); });
        show($("[data-loading]", root), false); show($("[data-tabs]", root), true);
        show($("[data-panel=students]", root), true);
      });
    }).catch(function (e) { $("[data-loading]", root).textContent = e.message; });
  }
})();
