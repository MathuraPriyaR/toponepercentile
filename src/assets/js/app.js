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

  var shellMe = null;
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
      return Promise.all([api("/api/series"), api("/api/analysis")]).then(function (r) {
        show(hLoading, false);
        var tests = allTests(r[0]), attempts = r[1].attempts;
        if (!u.welcomed && !attempts.length) showWelcome();
        var inProg = tests.filter(function (t) { return t.status === "in_progress"; })[0];
        var open = tests.filter(function (t) { return t.status === "open"; })[0];
        var soon = tests.filter(function (t) { return t.status === "upcoming"; }).sort(function (a, b) { return a.opensAt - b.opensAt; })[0];
        $("[data-sub]", root).textContent = tests.length ? (attempts.length + " of " + tests.length + " tests done" + (u.class ? " · " + u.class : "")) : "TOP Test Series";
        if (inProg) hero("In progress", inProg.title, "Your timer is running. Pick up where you left off.", "Resume", "/test/?id=" + inProg.id);
        else if (open) hero(attempts.length ? "Next up" : "Start here", open.title, open.questionCount + " questions · " + open.durationMin + " minutes" + (open.closesAt ? " · closes " + fmtDate(open.closesAt) : ""), "Start", "/test/?id=" + open.id);
        else if (soon) hero("Next test", soon.title, "Opens " + fmtDate(soon.opensAt) + ".", "See all tests", "/account/tests/");
        else if (tests.length) hero("All caught up", "You have finished every test unlocked so far.", "New tests will appear here as TOP adds them.", attempts.length ? "See your analysis" : null, "/account/analysis/");
        else hero("Coming soon", "Your tests will appear here", "Your account is approved. TOP will unlock your test series soon.");

        if (!attempts.length) { show($("[data-preview]", root), true); return; }
        var last = attempts[attempts.length - 1];
        var ps = attempts.map(function (a) { return pct(a.score, a.max); });
        var tiles = $("[data-tiles]", root);
        tiles.append(
          tile(last.score + " / " + last.max, "Latest score", last.title),
          tile(Math.max.apply(null, ps) + "%", "Best"),
          tile(Math.round(ps.reduce(function (a, b) { return a + b; }, 0) / ps.length) + "%", "Average"),
          tile(String(attempts.length), attempts.length === 1 ? "Test taken" : "Tests taken")
        );
        gainItems(gains(attempts), 3).forEach(function (li) { $("[data-gain]", root).append(li); });
        show($("[data-progress]", root), true);
      });
    }).catch(function (e) { hLoading.textContent = e.message; });
  }

  if (page === "tests") {
    var tLoading = $("[data-loading]", root);
    var TS = { tests: [], series: "all", kind: "full", filter: "all", q: "" };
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
          el("p", { class: "tc-series", text: t.seriesTitle }),
          el("ul", { class: "tc-chips" }, chips.map(function (c) { return el("li", { text: c }); }).concat(!t.published ? [el("li", { class: "is-hidden-chip", text: "Hidden from students" })] : [])),
        ]),
        action,
      ]);
    };
    var draw = function () {
      var base = TS.tests.filter(function (t) { return (TS.series === "all" || String(t.seriesId) === TS.series) && (t.kind || "full") === TS.kind; });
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
    $("[data-search]", root).addEventListener("input", function (e) { TS.q = e.target.value; draw(); });

    shellMe.then(function (u) {
      if (u.status === "pending") { show(tLoading, false); show($("[data-pending]", root), true); return; }
      return api("/api/series").then(function (d) {
        show(tLoading, false);
        TS.tests = allTests(d);
        if (!d.series.length) { show($("[data-empty]", root), true); return; }
        if (d.series.length > 1) {
          var st = $("[data-series-tabs]", root);
          st.append(el("button", { type: "button", class: "is-on", "data-series-id": "all", text: "All series" }));
          d.series.forEach(function (s) { st.append(el("button", { type: "button", "data-series-id": String(s.id), text: s.title })); });
          show(st, true);
        } else $("[data-sub]", root).textContent = d.series[0].title;
        // Chapter-wise tests: the switch appears only once TOP adds a chapter test.
        if (TS.tests.some(function (t) { return t.kind === "chapter"; })) show($("[data-kind-tabs]", root), true);
        show($("[data-browser]", root), true);
        draw();
      });
    }).catch(function (e) { tLoading.textContent = e.message; });
  }

  if (page === "analysis") {
    var aLoading = $("[data-loading]", root);
    shellMe.then(function () { return api("/api/analysis"); }).then(function (d) {
      show(aLoading, false);
      var A = d.attempts;
      if (!A.length) { show($("[data-empty]", root), true); return; }
      var ps = A.map(function (a) { return pct(a.score, a.max); });
      var attempted = 0, correct = 0, secs = 0, qs = 0;
      A.forEach(function (a) {
        attempted += a.correct + a.wrong + a.partial; correct += a.correct;
        Object.keys(a.timeBySubject).forEach(function (k) { secs += a.timeBySubject[k]; });
        qs += a.correct + a.wrong + a.partial + a.skipped;
      });
      $("[data-tiles]", root).append(
        tile(String(A.length), A.length === 1 ? "Test taken" : "Tests taken"),
        tile(Math.round(ps.reduce(function (a, b) { return a + b; }, 0) / ps.length) + "%", "Average score"),
        tile(Math.max.apply(null, ps) + "%", "Best score"),
        tile(pct(correct, attempted) + "%", "Accuracy", "of questions answered"),
        secs ? tile(fmtSecs(secs / qs), "Per question", "average time") : ""
      );
      gainItems(gains(A), 6).forEach(function (li) { $("[data-gain]", root).append(li); });

      var trend = $("[data-trend]", root);
      A.forEach(function (a, i) {
        var p = ps[i];
        trend.append(el("li", {}, [
          el("a", { href: "/result/?attempt=" + a.id, class: "trend-name" }, [el("strong", { text: a.title }), el("small", { text: fmtDate(a.submittedAt) })]),
          el("span", { class: "trend-bar" }, [
            el("span", { class: "trend-fill lvl-" + level(p), style: "width:" + Math.max(0, Math.min(100, p)) + "%" }),
            a.batchAvg !== null ? el("span", { class: "trend-avg", style: "left:" + a.batchAvg + "%", title: "Batch average " + a.batchAvg + "%" }) : null,
          ]),
          el("span", { class: "trend-num" }, [el("strong", { text: p + "%" }), a.batchAvg !== null ? el("small", { text: "avg " + a.batchAvg + "%" }) : null]),
        ]));
      });

      var subj = {};
      A.forEach(function (a) {
        Object.keys(a.bySubject).forEach(function (k) {
          var x = a.bySubject[k], m = subj[k] || (subj[k] = { score: 0, max: 0, correct: 0, wrong: 0, skipped: 0, total: 0, secs: 0 });
          m.score += x.score; m.max += x.max; m.correct += x.correct; m.wrong += x.wrong + (x.partial || 0); m.skipped += x.skipped; m.total += x.total;
          m.secs += a.timeBySubject[k] || 0;
        });
      });
      var st = $("[data-subjects]", root);
      st.append(el("thead", {}, [el("tr", {}, ["Subject", "Marks", "Accuracy", "Left out", "Time per question", "Score"].map(function (h) { return el("th", { text: h }); }))]));
      st.append(el("tbody", {}, Object.keys(subj).map(function (k) {
        var m = subj[k];
        return el("tr", {}, [el("td", {}, [el("span", { class: subjClass(k), text: k })]), el("td", { text: (Math.round(m.score * 100) / 100) + " / " + m.max }),
          el("td", { text: pct(m.correct, m.correct + m.wrong) + "%" }), el("td", { text: m.skipped + " of " + m.total }),
          el("td", { text: m.secs ? fmtSecs(m.secs / m.total) : "–" }), el("td", {}, [bar(pct(m.score, m.max))])]);
      })));

      var tg = $("[data-topics]", root);
      gains(A).sort(function (x, y) { return x.pct - y.pct; }).forEach(function (g) {
        var parts = g.name.split(" · ");
        tg.append(el("div", { class: "topic lvl-" + level(g.pct) }, [
          el("strong", { text: parts[1] || parts[0] }), parts[1] ? el("small", { class: subjClass(parts[0]), text: parts[0] }) : null,
          el("span", { text: g.pct + "% · " + g.correct + " of " + g.total + " right" }),
        ]));
      });
      show($("[data-body]", root), true);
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
    var st = { questions: [], answers: {}, seen: {}, times: {}, cur: 0, offset: 0, deadline: 0, attemptId: null, submitting: false, pending: {}, saving: 0, qStart: null };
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
      return (Array.isArray(v) ? v : [v]).map(function (i) { return String.fromCharCode(65 + Number(i)); }).join(", ");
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
      var topics = Object.keys(b.byTopic).map(function (k) { return [k, b.byTopic[k]]; })
        .sort(function (x, y) { return pct(x[1].score, x[1].max) - pct(y[1].score, y[1].max); })
        .map(function (t) { var x = t[1]; return [t[0], x.score + " / " + x.max, x.correct + " of " + x.total, bar(pct(x.score, x.max))]; });
      table($("[data-topics]", root), ["Topic", "Marks", "Correct", "Score"], topics);

      if (d.questions) {
        var list = $("[data-questions]", root);
        d.questions.forEach(function (q, i) {
          var r = q.result.status;
          var body = el("div", { class: "rq-body", text: q.body });
          var li = el("li", { class: "rq rq-" + r, "data-status": r === "partial" ? "wrong" : r }, [
            el("div", { class: "rq-head" }, [el("strong", { text: "Q" + (i + 1) }), el("span", { class: "rq-tag", text: { correct: "Correct", wrong: "Wrong", partial: "Partly correct", skipped: "Not answered" }[r] + " · " + (q.result.marks > 0 ? "+" : "") + q.result.marks }), times[q.id] ? el("span", { class: "rq-time", text: fmtSecs(times[q.id]) }) : null, el("span", { class: "rq-topic", text: q.subject + (q.topic ? " · " + q.topic : "") })]),
            body,
            q.image ? el("img", { class: "q-img", src: q.image, alt: "" }) : null,
            q.options ? el("ol", { class: "rq-opts", type: "A" }, q.options.map(function (o, k) {
              var right = q.answer.indexOf(k) !== -1, mine = (Array.isArray(q.yours) ? q.yours : [q.yours]).indexOf(k) !== -1;
              return el("li", { class: (right ? "is-right" : "") + (mine ? " is-mine" : "") }, [o]);
            })) : null,
            el("p", { class: "rq-ans" }, [el("span", {}, ["Your answer: ", el("strong", { text: fmtAns(q, q.yours) })]), el("span", {}, ["Correct answer: ", el("strong", { text: fmtAns(q, q.answer) })])]),
            q.solution ? el("div", { class: "rq-sol" }, [el("strong", { text: "Solution" }), el("div", { text: q.solution })]) : null,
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
    var S = { users: [], series: [], attempts: [] };
    var alertEl = $("[data-alert]", root);
    var note = function (msg, bad) { alertEl.textContent = msg; alertEl.classList.toggle("is-bad", !!bad); show(alertEl, true); clearTimeout(note.t); note.t = setTimeout(function () { show(alertEl, false); }, 5000); };
    var act = function (p) { return p.then(function () { return reload(); }).catch(function (e) { note(e.message, true); }); };

    var reload = function () {
      return Promise.all([api("/api/admin/users"), api("/api/admin/series"), api("/api/admin/attempts")]).then(function (r) {
        S.users = r[0].users; S.series = r[1].series; S.attempts = r[2].attempts;
        drawStudents(); drawSeries(); drawAttempts();
      });
    };

    var tabs = $$("[data-tab]", root);
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        tabs.forEach(function (x) { x.setAttribute("aria-selected", String(x === t)); });
        $$("[data-panel]", root).forEach(function (p) { show(p, p.getAttribute("data-panel") === t.getAttribute("data-tab")); });
      });
    });

    var drawStudents = function () {
      var only = $("[data-only-pending]", root).checked;
      var pending = S.users.filter(function (u) { return u.status === "pending"; }).length;
      $("[data-pending-count]", root).textContent = pending ? pending : "";
      var rows = S.users.filter(function (u) { return !only || u.status === "pending"; });
      var t = $("[data-students]", root); t.innerHTML = "";
      t.append(el("thead", {}, [el("tr", {}, ["Student", "Class", "Parent", "Status", "Test series", ""].map(function (h) { return el("th", { text: h }); }))]));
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
      if (!S.series.length) wrap.append(el("p", { class: "muted", text: "No test series yet. Create one above." }));
      S.series.forEach(function (s) {
        var rows = s.tests.map(function (t) {
          rsel.append(el("option", { value: t.id, text: s.title + " · " + t.title }));
          var file = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: function (e) {
            var fd = new FormData(); Array.prototype.forEach.call(e.target.files, function (f) { fd.append("files", f); });
            api("/api/admin/tests/" + t.id + "/images", { method: "POST", body: fd }).then(function (r) { note("Uploaded " + r.saved.join(", ")); }).catch(function (er) { note(er.message, true); });
          } });
          return el("tr", {}, [
            el("td", {}, [el("strong", { text: t.title }), t.kind === "chapter" ? el("span", { class: "badge", text: "Chapter test" }) : null, el("br"), el("span", { class: "muted small", text: t.slug + (t.opens_at ? " · opens " + fmtDate(t.opens_at) : "") + (t.closes_at ? " · closes " + fmtDate(t.closes_at) : "") })]),
            el("td", { text: t.question_count + " Q · " + t.duration_min + " min" }),
            el("td", { text: t.attempt_count }),
            el("td", {}, [el("label", { class: "switch" }, [el("input", { type: "checkbox", checked: !!t.published, onchange: function (e) { act(api("/api/admin/tests/" + t.id, { method: "PATCH", body: { published: e.target.checked } })); } }), "Visible to students"])]),
            el("td", {}, [el("label", { class: "switch" }, [el("input", { type: "checkbox", checked: !!t.answers_released, onchange: function (e) { act(api("/api/admin/tests/" + t.id, { method: "PATCH", body: { answersReleased: e.target.checked } })); } }), "Show answers after submit"])]),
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
          rows.length ? el("div", { class: "table-wrap" }, [el("table", { class: "app-table" }, [
            el("thead", {}, [el("tr", {}, ["Test", "Length", "Attempts", "Students", "Answers", ""].map(function (h) { return el("th", { text: h }); }))]),
            el("tbody", {}, rows),
          ])]) : el("p", { class: "muted", text: "No tests yet. Import one above." }),
        ]));
      });
      if (rkeep) rsel.value = rkeep;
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
    };
    $("[data-result-test]", root).addEventListener("change", drawAttempts);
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

    var ns = $("[data-new-series]", root);
    onSubmit(ns, function () {
      return api("/api/admin/series", { method: "POST", body: formData(ns) }).then(function () { ns.reset(); note("Series created."); return reload(); });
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
        show($("[data-loading]", root), false); show($("[data-tabs]", root), true);
        show($("[data-panel=students]", root), true);
      });
    }).catch(function (e) { $("[data-loading]", root).textContent = e.message; });
  }
})();
