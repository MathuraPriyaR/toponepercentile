(function () {
  "use strict";

  // Analytics: fire Plausible events if configured; harmless otherwise.
  function track(name, props) {
    if (typeof window.plausible === "function") window.plausible(name, props ? { props: props } : undefined);
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-track]");
    if (el && !el.closest("form")) track(el.getAttribute("data-track"), { page: location.pathname });
  });

  // Logged-in students see "My tests" instead of "Student login" (top_li is a non-secret flag cookie).
  if (/(?:^|;\s*)top_li=1/.test(document.cookie)) {
    document.querySelectorAll("[data-login-link]").forEach(function (a) {
      a.href = "/account/";
      var t = a.querySelector("span"); if (t) t.textContent = "My tests";
    });
  }

  // Mobile nav
  var toggle = document.querySelector("[data-nav-toggle]");
  var nav = document.querySelector("[data-nav]");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  // Dismissible announcement (remembered for the session)
  var bar = document.querySelector("[data-announce]");
  if (bar) {
    try { if (sessionStorage.getItem("top-announce-closed") === "1") bar.hidden = true; } catch (_) {}
    var close = bar.querySelector("[data-announce-close]");
    if (close) close.addEventListener("click", function () {
      bar.hidden = true;
      try { sessionStorage.setItem("top-announce-closed", "1"); } catch (_) {}
    });
  }

  // Review carousel: auto-scrolls every 4s; pauses on hover/focus or when the tab is hidden. No auto-scroll for prefers-reduced-motion.
  document.querySelectorAll("[data-carousel]").forEach(function (root) {
    var slides = root.querySelectorAll("[data-slide]");
    var dots = root.querySelectorAll("[data-dot]");
    if (slides.length < 2) return;
    var i = 0, timer = null, hovering = false;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) {
        var on = k === i;
        s.classList.toggle("is-active", on);
        s.setAttribute("aria-hidden", on ? "false" : "true");
      });
      dots.forEach(function (d, k) {
        d.classList.toggle("is-active", k === i);
        if (k === i) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current");
      });
    }
    function stop() { clearInterval(timer); timer = null; }
    function start() {
      stop();
      if (reduce || hovering || document.hidden) return;
      timer = setInterval(function () { show(i + 1); }, 4000);
    }
    root.querySelector("[data-next]").addEventListener("click", function () { show(i + 1); start(); });
    root.querySelector("[data-prev]").addEventListener("click", function () { show(i - 1); start(); });
    dots.forEach(function (d) { d.addEventListener("click", function () { show(+d.getAttribute("data-dot")); start(); }); });
    root.addEventListener("mouseenter", function () { hovering = true; stop(); });
    root.addEventListener("mouseleave", function () { hovering = false; start(); });
    root.addEventListener("focusin", function () { hovering = true; stop(); });
    root.addEventListener("focusout", function () { hovering = false; start(); });
    document.addEventListener("visibilitychange", start);
    // swipe on touch screens
    var x0 = null;
    root.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); start(); }
    });
    start();
  });

  // Background particles in Brownian motion (canvas behind the results section).
  document.querySelectorAll("[data-brownian]").forEach(function (host) {
    var canvas = host.querySelector("canvas.brownian");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var colors = ["212,168,67", "22,42,82", "120,135,160"];
    var parts = [], w = 0, h = 0, raf = null, visible = false;
    function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
    function setup() {
      var r = host.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(90, Math.max(30, (w * h) / 16000)));
      parts = [];
      for (var i = 0; i < n; i++) {
        var big = Math.random() < 0.12;
        parts.push({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0,
          r: big ? 5 + Math.random() * 4 : 1.5 + Math.random() * 2.5,
          kick: big ? 0.18 : 0.45, c: colors[i % colors.length],
          a: big ? 0.28 : 0.35 + Math.random() * 0.3 });
      }
      draw();
    }
    function step() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.vx = p.vx * 0.9 + gauss() * p.kick; p.vy = p.vy * 0.9 + gauss() * p.kick;
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) { p.vx = -p.vx; p.x = Math.max(0, Math.min(w, p.x)); }
        if (p.y < 0 || p.y > h) { p.vy = -p.vy; p.y = Math.max(0, Math.min(h, p.y)); }
      }
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + p.c + "," + p.a + ")"; ctx.fill();
      }
    }
    function loop() { step(); draw(); raf = requestAnimationFrame(loop); }
    function start() { if (!raf && visible && !document.hidden && !reduce) raf = requestAnimationFrame(loop); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = null; }
    setup();
    if ("ResizeObserver" in window) { var t; new ResizeObserver(function () { clearTimeout(t); t = setTimeout(setup, 150); }).observe(host); }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(host);
    } else { visible = true; start(); }
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
  });

  // Results as circles in Brownian motion: each bubble gets small random kicks
  // (a damped random walk), bounces off the edges and is pushed apart from the others.
  // Hovering or focusing a bubble holds it still. Off-screen, hidden tab or
  // prefers-reduced-motion: no motion (bubbles stay in a tidy grid without JS).
  document.querySelectorAll("[data-bubbles]").forEach(function (field) {
    var els = Array.prototype.slice.call(field.querySelectorAll(".bubble"));
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || els.length < 2) return;
    var bs = [], W = 0, H = 0, raf = null, visible = false;
    function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

    function layout() {
      field.classList.add("is-floating");
      W = field.clientWidth;
      var d = els[0].offsetWidth;
      // Give every circle a cell with room to wander (about 40% wider than the circle),
      // so the field grows as results are added.
      var room = d * 1.4;
      var cols = Math.max(1, Math.min(els.length, Math.floor(W / room) || 1));
      var rowH = d * 1.25;
      // Narrow screens: still use two columns if two circles fit, with shorter rows.
      if (cols < 2 && els.length > 1 && W >= 2 * d + 16) { cols = 2; rowH = d * 1.35; }
      var rows = Math.ceil(els.length / cols);
      H = Math.max(Math.round(rows * rowH), 0);
      field.style.height = H + "px";
      var cw = W / cols, ch = H / rows;
      bs = els.map(function (el, i) {
        var c = i % cols, r = Math.floor(i / cols);
        var old = bs[i];
        return {
          el: el, d: d, held: old ? old.held : false,
          x: c * cw + (cw - d) / 2 + gauss() * 10,
          y: r * ch + (ch - d) / 2 + gauss() * 10,
          vx: 0, vy: 0
        };
      });
      bs.forEach(clamp); paint();
    }
    function clamp(b) {
      if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx); }
      if (b.y < 0) { b.y = 0; b.vy = Math.abs(b.vy); }
      if (b.x > W - b.d) { b.x = W - b.d; b.vx = -Math.abs(b.vx); }
      if (b.y > H - b.d) { b.y = H - b.d; b.vy = -Math.abs(b.vy); }
    }
    function step() {
      var i, j, a, b;
      for (i = 0; i < bs.length; i++) {
        a = bs[i];
        if (a.held) { a.vx = a.vy = 0; continue; }
        a.vx = a.vx * 0.97 + gauss() * 0.32;
        a.vy = a.vy * 0.97 + gauss() * 0.32;
        a.x += a.vx; a.y += a.vy;
      }
      for (i = 0; i < bs.length; i++) for (j = i + 1; j < bs.length; j++) {
        a = bs[i]; b = bs[j];
        var dx = (b.x + b.d / 2) - (a.x + a.d / 2), dy = (b.y + b.d / 2) - (a.y + a.d / 2);
        var dist = Math.sqrt(dx * dx + dy * dy) || 0.01, min = (a.d + b.d) / 2 + 12;
        if (dist < min) {
          var push = (min - dist) / 2, nx = dx / dist, ny = dy / dist;
          if (!a.held) { a.x -= nx * push; a.y -= ny * push; a.vx -= nx * 0.3; a.vy -= ny * 0.3; }
          if (!b.held) { b.x += nx * push; b.y += ny * push; b.vx += nx * 0.3; b.vy += ny * 0.3; }
        }
      }
      bs.forEach(clamp);
    }
    function paint() { bs.forEach(function (b) { b.el.style.transform = "translate(" + b.x.toFixed(1) + "px," + b.y.toFixed(1) + "px)"; }); }
    function loop() { step(); paint(); raf = requestAnimationFrame(loop); }
    function start() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = null; }

    els.forEach(function (el, i) {
      function hold(v) { return function () { if (bs[i]) bs[i].held = v; }; }
      el.addEventListener("mouseenter", hold(true)); el.addEventListener("mouseleave", hold(false));
      el.addEventListener("focus", hold(true)); el.addEventListener("blur", hold(false));
    });
    layout();
    var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(layout, 150); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(field);
    } else { visible = true; start(); }
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
  });

  // WhatsApp enquiry forms
  document.querySelectorAll("[data-wa-form]").forEach(function (form) {
    var errorEl = form.querySelector("[data-form-error]");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = form.elements;
      var parent = f.parent.value.trim();
      var cls = f["class"].value;
      [f.parent, f["class"]].forEach(function (input) {
        input.setAttribute("aria-invalid", input.value.trim() ? "false" : "true");
      });
      if (!parent || !cls) {
        if (errorEl) errorEl.hidden = false;
        (parent ? f["class"] : f.parent).focus();
        return;
      }
      if (errorEl) errorEl.hidden = true;

      var lines = [
        "Hi Top One Percentile, I'd like to book a free demo class.",
        "",
        "Parent: " + parent,
        "Student's class: " + cls,
        "Course: " + (f.course.value || "Not sure yet"),
        f.mode.value ? "Preferred mode: " + f.mode.value : "",
        f.message.value.trim() ? "Message: " + f.message.value.trim() : ""
      ].filter(function (l, i) { return l !== "" || i === 1; });

      track("enquiry_click", { course: f.course.value || "unspecified", page: location.pathname });
      var url = "https://wa.me/" + form.getAttribute("data-wa-number") + "?text=" + encodeURIComponent(lines.join("\n"));
      window.open(url, "_blank", "noopener");
    });
  });

  // Email links: many computers have no mail app set up, so a mailto: click
  // does nothing. Still try the mail app, but also copy the address and offer Gmail.
  var mailToast = null, mailTimer = null;
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!a) return;
    var href = a.getAttribute("href"), q = href.indexOf("?");
    var addr = decodeURIComponent(href.slice(7, q < 0 ? undefined : q));
    var params = new URLSearchParams(q < 0 ? "" : href.slice(q + 1));
    var gmail = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(addr) +
      (params.get("subject") ? "&su=" + encodeURIComponent(params.get("subject")) : "");
    var copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(addr).then(function () { copied = true; show(); }, show);
    } else { show(); }
    function show() {
      if (!mailToast) {
        mailToast = document.createElement("div");
        mailToast.className = "mail-toast";
        mailToast.setAttribute("role", "status");
        document.body.appendChild(mailToast);
      }
      mailToast.innerHTML = "";
      var t = document.createElement("span");
      t.textContent = copied ? "Email address copied: " + addr : addr;
      var g = document.createElement("a");
      g.href = gmail; g.target = "_blank"; g.rel = "noopener"; g.textContent = "Open in Gmail";
      var x = document.createElement("button");
      x.type = "button"; x.setAttribute("aria-label", "Close"); x.textContent = "\u00d7";
      x.onclick = function () { mailToast.classList.remove("is-on"); };
      mailToast.append(t, g, x);
      mailToast.classList.add("is-on");
      clearTimeout(mailTimer);
      mailTimer = setTimeout(function () { mailToast.classList.remove("is-on"); }, 7000);
    }
  });
})();
