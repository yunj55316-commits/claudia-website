/* Claudia Next: the plugin library, smart next steps and final polish touches. */
(function (root) {
  "use strict";
  var app = root.ClaudiaApp;
  if (!app) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var calm = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ================= Plugins library ================= */
  var cache3d = null, state = { tab: "all", q: "" };

  function load3d() {
    if (cache3d) return cache3d;
    cache3d = Promise.all([
      fetch("/api/content?type=3d").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch("/plugins/web-plugins.json").then(function (r) { return r.ok ? r.json() : { plugins: [] }; }).catch(function () { return { plugins: [] }; })
    ]).then(function (res) {
      return { d3: res[0] || { addons: {}, nested: {}, libs: [], community: null, threeVersion: "" }, web: (res[1] && res[1].plugins) || [] };
    });
    return cache3d;
  }

  var TAGS = {
    css: "design", js: "design", ts: "design", jsx: "design", tsx: "design", svg: "design", html: "design",
    py: "code", sh: "code", bash: "code", json: "code", sql: "code", md: "code", txt: "code", mjs: "code", cjs: "code"
  };
  function extOf(path) { var m = /\.([a-z0-9]+)$/i.exec(String(path || "")); return m ? m[1].toLowerCase() : ""; }

  function addonCount(d) {
    var n = 0;
    Object.keys(d.addons || {}).forEach(function (g) { n += (d.addons[g] || []).length; });
    Object.keys(d.nested || {}).forEach(function (g) { n += (d.nested[g] || []).length; });
    return n;
  }

  function textMatch(q, parts) { return !q || parts.join(" ").toLowerCase().indexOf(q) >= 0; }

  function renderAll(box, data, container) {
    var out = "", q = state.q.trim().toLowerCase();
    if (state.tab === "all" || state.tab === "three") {
      var groups = Object.keys(data.d3.addons || {}).sort();
      var nested = Object.keys(data.d3.nested || {});
      var libs = (data.d3.libs || []).filter(function (l) { return textMatch(q, [l.name, l.use, l.version]); });
      out += '<div class="lib-tabs">' + ["all", "three", "in-project"].map(function (t) {
        return '<button data-tab="' + t + '" class="' + (state.tab === t ? "on" : "") + '">' + (t === "three" ? "Three.js toolbox" : t === "in-project" ? "In this project" : "All") + "</button>";
      }).join("") + "</div>";
      out += '<input class="lib-search" placeholder="Search plugins, addons and libraries…" value="' + esc(state.q) + '">';
      if (libs.length) {
        out += '<div class="lp-label">Libraries · Three.js ' + esc(data.d3.threeVersion || "") + "</div>";
        libs.forEach(function (l) {
          out += '<div class="lib-plugin"><span class="lp-ico">' + (l.name.indexOf("react") >= 0 ? "⚛️" : "🧩") + '</span><div class="lp-main"><div class="lp-name">' + esc(l.name) + ' <span class="lp-tag">' + esc(l.version) + '</span></div><div class="lp-desc">' + esc(l.use) + '</div></div><button class="lp-use" data-use="' + esc(l.name) + '">Use</button></div>';
        });
      }
      var addonRows = 0;
      groups.forEach(function (g) {
        var list = (data.d3.addons[g] || []).filter(function (n) { return !q || g.indexOf(q) >= 0 || n.toLowerCase().indexOf(q) >= 0; });
        if (!list.length) return;
        addonRows += list.length;
        out += '<div class="lp-label">' + esc(g) + " · " + list.length + '</div><div class="lib-addons">' + list.map(function (n) {
          return '<button data-use="three/addons/' + esc(g + "/" + n + ".js") + '">' + esc(n) + "</button>";
        }).join("") + "</div>";
      });
      nested.forEach(function (g) {
        var list = (data.d3.nested[g] || []).filter(function (n) { return !q || g.indexOf(q) >= 0 || n.toLowerCase().indexOf(q) >= 0; });
        if (!list.length) return;
        addonRows += list.length;
        out += '<div class="lp-label">' + esc(g) + " · " + list.length + '</div><div class="lib-addons">' + list.map(function (n) {
          return '<button data-use="three/addons/' + esc(n) + '">' + esc(n.split("/").pop().replace(/\.js$/, "")) + "</button>";
        }).join("") + "</div>";
      });
      var comm = (data.d3.community && data.d3.community.packages) || [];
      var commHit = q ? comm.filter(function (p) { return textMatch(q, [p.name, p.description || ""]); }).slice(0, 24) : [];
      if (commHit.length) {
        out += '<div class="lp-label">Community (npm) · ' + (data.d3.community.count || comm.length) + " packages indexed</div>";
        commHit.forEach(function (p) {
          out += '<div class="lib-plugin"><span class="lp-ico">📦</span><div class="lp-main"><div class="lp-name">' + esc(p.name) + ' <span class="lp-tag">' + esc(p.version) + '</span></div><div class="lp-desc">' + esc(p.description || "") + '</div></div><span class="lp-stat">' + (p.monthly > 1000 ? Math.round(p.monthly / 1000) + "k/mo" : (p.monthly || 0) + "/mo") + "</span></div>";
        });
      }
      out += '<div class="lib-count">' + (addonRows || Object.keys(data.d3.addons || {}).length ? addonCount(data.d3) + " official Three.js addons in " + groups.length + " groups, " + (data.d3.libs || []).length + " libraries" + (q ? " · showing " + addonRows + " matching addons" : "") + (comm.length ? ", " + comm.length + " community packages" : "") : "No 3D plugins loaded.") + "</div>";
    }
    if (state.tab === "all" || state.tab === "in-project") {
      var files = app.files().filter(function (f) { return f.code; });
      if (files.length) {
        out += '<div class="lp-label">In this project</div>';
        files.forEach(function (f) {
          out += '<div class="lib-plugin"><span class="lp-ico">' + (f.lang === "html" ? "🌐" : f.lang === "css" ? "🎨" : f.lang === "js" ? "⚙️" : "📄") + '</span><div class="lp-main"><div class="lp-name">' + esc(f.path) + '</div><div class="lp-desc">' + esc((f.lang || "file") + " · " + String(f.code).split("\n").length + " lines") + '</div></div><button class="lp-use" data-open-file="' + esc(f.path) + '">Open</button></div>';
        });
      }
    }
    container.innerHTML = out;
    var search = container.querySelector(".lib-search");
    if (search) {
      search.addEventListener("input", function () { state.q = search.value; redraw(); var s = container.querySelector(".lib-search"); if (s) { s.focus(); try { s.setSelectionRange(s.value.length, s.value.length); } catch (e) {} } });
    }
    container.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { state.tab = b.dataset.tab; redraw(); });
    });
    container.querySelectorAll("[data-use]").forEach(function (b) {
      b.addEventListener("click", function () {
        app.fill("Use " + b.dataset.use + " in this project: ");
        $("#overlay").hidden = true;
      });
    });
    container.querySelectorAll("[data-open-file]").forEach(function (b) {
      b.addEventListener("click", function () {
        var f = app.files().filter(function (x) { return x.path === b.dataset.openFile; })[0];
        if (f) { $("#overlay").hidden = true; app.select(f, "code"); }
      });
    });
  }

  function redraw() {
    var container = $("#lib-plugins");
    if (!container) return;
    var data = cache3dValue;
    if (data) renderAll(null, data, container);
  }
  var cache3dValue = null;

  function openPlugins() {
    var body = app.modal("Plugins", '<div class="lib-count">Loading the plugin library…</div>');
    load3d().then(function (data) {
      cache3dValue = data;
      body.innerHTML = '<div id="lib-plugins"></div>';
      redraw();
    });
  }

  /* ================= smart next steps ================= */
  var GENERIC = [
    ["✨", "Polish design", "Polish the design of this project: stronger hierarchy and spacing, better colors and type, hover states, gentle motion and good empty states. Keep every feature."],
    ["📱", "Mobile check", "Make this project work perfectly on phones: no horizontal scroll, 44px tap targets, a working mobile menu and readable text at 360px."],
    ["🐞", "Find and fix bugs", "Read every file, find bugs and broken links or buttons, explain the root causes briefly and send the corrected files."],
    ["➕", "Add a feature", "Suggest the most useful missing feature for this project, then build it."],
    ["🌙", "Add dark mode", "Add a dark mode with a toggle that remembers the choice and keeps good contrast."]
  ];
  function contextSteps() {
    var files = app.files().filter(function (f) { return f.code; });
    if (!files.length) return null;
    var all = files.map(function (f) { return f.code; }).join("\n");
    var out = [];
    if (/<html|<!doctype/i.test(all)) out.push(["🚀", "Add 3D hero", "Add a cinematic 3D hero section to this site with Three.js: floating shapes, cursor parallax and a short headline. Keep the rest of the page."]);
    if (/\.html/i.test(files.map(function (f) { return f.path; }).join(" ")) && !/localStorage|sessionStorage/.test(all)) out.push(["💾", "Save data", "Make this app remember what the user does: save state to localStorage safely so a refresh keeps it."]);
    if (!/prefers-color-scheme|data-theme|\.dark/.test(all)) out.push(["🌙", "Add dark mode", "Add a dark mode with a toggle that remembers the choice and keeps good contrast."]);
    if (!/prefers-reduced-motion/.test(all)) out.push(["🎞️", "Add smooth motion", "Add tasteful scroll and hover animations, and respect prefers-reduced-motion."]);
    return out.slice(0, 4);
  }
  function syncNext() {
    var box = $(".next-steps");
    if (!box) return;
    var busy = $("#send-btn").classList.contains("stop");
    var hasChat = document.body.classList.contains("has-chat");
    var inputVal = ($("#input") && $("#input").value) || "";
    if (!(hasChat && !busy && !inputVal)) { box.hidden = true; return; }
    var ctx = contextSteps() || GENERIC.slice(0, 4);
    var sig = ctx.map(function (c) { return c[1]; }).join("|");
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.innerHTML = ctx.map(function (a, i) { return '<button type="button" data-nextx="' + i + '">' + a[0] + " " + esc(a[1]) + "</button>"; }).join("");
      box._steps = ctx;
    }
    box.hidden = false;
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-nextx]");
    if (!b) return;
    var box = $(".next-steps");
    var steps = box && box._steps;
    if (steps && steps[Number(b.dataset.nextx)]) { e.stopPropagation(); app.fill(steps[Number(b.dataset.nextx)][2]); }
  }, true);
  // refresh chips whenever the chat or the file list changes
  var mo = new MutationObserver(function () { clearTimeout(mo._t); mo._t = setTimeout(syncNext, 80); });
  mo.observe($("#messages"), { childList: true, subtree: true });
  mo.observe($("#send-btn"), { attributes: true, attributeFilter: ["class", "hidden"] });
  if ($("#input")) $("#input").addEventListener("input", syncNext);
  setTimeout(syncNext, 300);

  /* ================= sidebar Plugins button and count ================= */
  var plugBtn = $("#btn-plugins");
  if (plugBtn) {
    plugBtn.addEventListener("click", function () {
      if (document.body.classList.contains("sb-open")) document.body.classList.remove("sb-open");
      openPlugins();
    });
    load3d().then(function (data) {
      var c = $("#plugins-count");
      if (c && data && data.d3) c.textContent = String(addonCount(data.d3) + (data.d3.libs || []).length);
    });
  }
  var libBtn = $("#btn-lib-foot");
  if (libBtn) { libBtn.title = "Plugins and files"; }

  root.ClaudiaNext = { openPlugins: openPlugins, syncNext: syncNext };
})(window);
