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

  // ---------- My tests ----------
  if (page === "account") {
    var loading = $("[data-loading]", root);
    $("[data-logout]", root).addEventListener("click", function () {
      api("/api/auth/logout", { method: "POST" }).then(function () { location.assign("/login/"); });
    });
    $("[data-resend]", root).addEventListener("click", function (e) {
      api("/api/auth/me", { method: "POST" }).then(function () { e.target.textContent = "Sent. Check your inbox."; e.target.disabled = true; });
    });

    var loadAccount = function () {
      return api("/api/auth/me").then(function (d) {
        var u = d.user;
        if (!u) return toLogin();
        $("[data-hello]", root).textContent = "Hi, " + (u.name || "there").split(" ")[0];
        show($("[data-staff-link]", root), u.role === "admin");
        if (!u.emailVerified) { $("[data-email]", root).textContent = u.email; show($("[data-verify]", root), true); }
        if (!u.profileComplete && u.role !== "admin") {
          show(loading, false);
          var pf = $("[data-profile-form]", root);
          pf.elements.name.value = u.name || "";
          if (u.class) pf.elements.class.value = u.class;
          show($("[data-profile]", root), true);
          onSubmit(pf, function () {
            return api("/api/auth/me", { method: "PATCH", body: formData(pf) }).then(function () { location.reload(); });
          });
          return;
        }
        if (u.status === "pending") { show(loading, false); show($("[data-pending]", root), true); return; }
        return api("/api/series").then(function (s) { show(loading, false); renderSeries(s); });
      }).catch(function (e) { loading.textContent = e.message; });
    };

    var renderSeries = function (data) {
      var wrap = $("[data-series]", root);
      wrap.innerHTML = "";
      if (!data.series.length) { show($("[data-empty]", root), true); return; }
      data.series.forEach(function (s) {
        var list = el("ul", { class: "test-list" });
        if (!s.tests.length) list.append(el("li", { class: "test-row is-empty", text: "Tests will appear here soon." }));
        s.tests.forEach(function (t) {
          var action, note = t.questionCount + " questions · " + t.durationMin + " min";
          if (t.status === "done") {
            action = el("a", { class: "btn btn-outline btn-sm", href: "/result/?attempt=" + t.attemptId, text: "View result" });
            note = "Score " + (t.score === null ? "being calculated" : t.score + " / " + t.maxScore);
          } else if (t.status === "in_progress") {
            action = el("a", { class: "btn btn-primary btn-sm", href: "/test/?id=" + t.id, text: "Resume" });
            note = "In progress";
          } else if (t.status === "upcoming") {
            action = el("span", { class: "badge", text: "Opens " + fmtDate(t.opensAt) });
          } else if (t.status === "closed") {
            action = el("span", { class: "badge badge-muted", text: "Closed" });
          } else {
            action = el("a", { class: "btn btn-primary btn-sm", href: "/test/?id=" + t.id, text: "Start test" });
            if (t.closesAt) note += " · closes " + fmtDate(t.closesAt);
          }
          list.append(el("li", { class: "test-row status-" + t.status }, [
            el("div", {}, [el("strong", { text: t.title }), !t.published ? el("span", { class: "badge badge-muted", text: "Hidden from students" }) : null, el("span", { class: "test-note", text: note })]),
            action,
          ]));
        });
        wrap.append(el("section", { class: "series-card" }, [
          el("div", { class: "series-head" }, [el("h2", { text: s.title }), el("span", { class: "badge", text: s.exam.replace("_", " ") })]),
          s.description ? el("p", { class: "series-desc", text: s.description }) : null,
          list,
        ]));
      });
    };
    loadAccount();
  }

  // ---------- exam player ----------
  if (page === "exam") {
    var testId = param("id");
    var st = { questions: [], answers: {}, seen: {}, cur: 0, offset: 0, deadline: 0, attemptId: null, submitting: false, pending: {}, saving: 0 };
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
      st.questions = d.questions;
      st.test = d.test;
      try { st.seen = JSON.parse(localStorage.getItem(seenKey()) || "{}"); } catch (_) { st.seen = {}; }
      document.title = d.test.title + " | TOP Test Series";
      $$("[data-title]", root).forEach(function (n) { n.textContent = d.test.title; });
      show($("[data-loading]", root), false);
      var fresh = !Object.keys(st.answers).length && !Object.keys(st.seen).length;
      if (fresh) intro(); else begin();
    }).catch(function (e) { if (e.status === 401) return toLogin(); fail(e.message); });

    var intro = function () {
      var t = st.test, box = $("[data-intro]", root);
      $("[data-series]", box).textContent = t.series;
      var facts = $("[data-facts]", box);
      var mins = Math.max(0, Math.round((st.deadline - nowSec()) / 60));
      [[st.questions.length, "questions"], [mins, "minutes left"], [t.sections.length, t.sections.length === 1 ? "section" : "sections"]].forEach(function (f) {
        facts.append(el("li", {}, [el("strong", { text: f[0] }), " " + f[1]]));
      });
      $("[data-instructions]", box).textContent = t.instructions || "";
      show(box, true);
      $("[data-begin]", box).addEventListener("click", function () { show(box, false); begin(); });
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
      st.cur = i;
      st.seen[cq().id] = 1;
      try { localStorage.setItem(seenKey(), JSON.stringify(st.seen)); } catch (_) {}
      renderQuestion(); renderPalette();
      $(".exam-q", root).scrollIntoView({ block: "start", behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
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
      var counts = { answered: 0, review: 0, left: 0 };
      st.questions.forEach(function (q) { var s = stateOf(q); if (s.answered) counts.answered++; else counts.left++; if (s.review) counts.review++; });
      $("[data-confirm-text]", root).textContent = "Answered " + counts.answered + " of " + st.questions.length + "." +
        (counts.left ? " " + counts.left + " not answered." : "") + (counts.review ? " " + counts.review + " marked for review." : "") + " You cannot change answers after submitting.";
      $("[data-confirm]", root).showModal();
    };
    var submit = function (auto) {
      if (st.submitting) return;
      st.submitting = true;
      window.removeEventListener("beforeunload", beforeUnload);
      commitTyped();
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
    var pct = function (a, b) { return b ? Math.round((a / b) * 100) : 0; };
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
    var bar = function (p) { return el("span", { class: "bar" }, [el("span", {}, [el("span", { style: "width:" + Math.min(100, Math.max(0, p)) + "%" })]), el("em", { text: p + "%" })]); };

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

      var subj = Object.keys(b.bySubject).map(function (k) { var x = b.bySubject[k]; return [k, x.score + " / " + x.max, x.correct, x.wrong, x.skipped, bar(pct(x.score, x.max))]; });
      table($("[data-subjects]", root), ["Subject", "Marks", "Correct", "Wrong", "Not answered", "Score"], subj);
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
            el("div", { class: "rq-head" }, [el("strong", { text: "Q" + (i + 1) }), el("span", { class: "rq-tag", text: { correct: "Correct", wrong: "Wrong", partial: "Partly correct", skipped: "Not answered" }[r] + " · " + (q.result.marks > 0 ? "+" : "") + q.result.marks }), el("span", { class: "rq-topic", text: q.subject + (q.topic ? " · " + q.topic : "") })]),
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
            el("td", {}, [el("strong", { text: t.title }), el("br"), el("span", { class: "muted small", text: t.slug + (t.opens_at ? " · opens " + fmtDate(t.opens_at) : "") + (t.closes_at ? " · closes " + fmtDate(t.closes_at) : "") })]),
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
