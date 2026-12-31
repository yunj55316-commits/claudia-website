/* Studio extras: build status, thinking line and the workspace panel. */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };

  /* The chat redraws on every streamed chunk, which would restart CSS animations.
     A negative delay keeps each loop where it was. */
  function phase(ms) { return "animation-delay:-" + (Date.now() % ms) + "ms"; }

  function cube(cls, style) {
    return '<span class="cube ' + (cls || "") + '" style="' + (style || "") + '"><i></i><i></i><i></i><i></i><i></i><i></i></span>';
  }

  /* ---------- building scene ---------- */
  var births = new Map(); // file path -> time each floor first appeared
  var MAX_FLOORS = 7;

  var KINDS = { html: "Page structure", htm: "Page structure", css: "Styling", js: "Interactions", mjs: "Interactions", ts: "Interactions", json: "Data", svg: "Artwork", md: "Notes", py: "Logic" };
  var STARS = [[8, 18], [16, 42], [27, 12], [38, 30], [61, 10], [70, 34], [82, 20], [93, 45], [52, 22], [88, 8]];
  var SKY = [34, 52, 26, 66, 40, 20, 30, 18, 24, 46, 70, 32, 56, 38];

  function building(file) {
    var lines = file.code.split("\n").length;
    var want = Math.min(MAX_FLOORS, 1 + Math.floor(lines / 14));
    var list = births.get(file.path) || [];
    var now = Date.now();
    while (list.length < want) list.push(Math.max(now, (list[list.length - 1] || 0) + 140));
    births.set(file.path, list);
    var floors = list.slice(0, want).map(function (born, i) {
      return '<div class="floor" style="--i:' + i + ";animation-delay:" + (born - now) + 'ms"><b class="top"></b><b class="front"></b><b class="side"></b></div>';
    }).join("");
    var stars = STARS.map(function (s, i) {
      return '<i style="left:' + s[0] + "%;top:" + s[1] + "%;" + phase(2400 + i * 170) + '"></i>';
    }).join("");
    var skyline = SKY.map(function (h) { return '<i style="height:' + h + 'px"></i>'; }).join("");
    var kind = KINDS[String(file.path).split(".").pop().toLowerCase()] || "Project file";
    var last = file.code.trimEnd().split("\n").pop() || "";
    return '<div class="build-card" role="status" aria-label="Building ' + esc(file.path) + '">'
      + '<div class="build-stage" aria-hidden="true">'
      + '<div class="build-stars">' + stars + '</div><div class="build-moon"></div><div class="build-skyline">' + skyline + "</div>"
      + '<span class="build-badge"><i style="' + phase(1200) + '"></i>Live build</span>'
      + '<div class="build-world" style="' + phase(9000) + '">'
      + '<div class="ground"></div>' + floors
      + '<div class="ghost" style="--i:' + want + ";" + phase(1400) + '"></div>'
      + '<div class="crane" style="' + phase(4200) + '"><b></b></div>'
      + "</div></div>"
      + '<div class="build-bar" aria-hidden="true"><i style="' + phase(1600) + '"></i></div>'
      + '<div class="build-info"><div class="build-head"><div class="build-title"><span class="shimmer" style="' + phase(1800) + '">Building</span> ' + esc(file.path) + '</div><span class="build-kind">' + kind + "</span></div>"
      + '<div class="build-sub">' + lines + (lines === 1 ? " line" : " lines") + " · " + want + (want === 1 ? " floor" : " floors") + " up</div>"
      + '<code class="build-line">' + esc(last.trim().slice(0, 90) || "…") + "</code></div></div>";
  }

  function doneIcon() {
    return '<span class="mini-tower" aria-hidden="true">' + cube("c1") + cube("c2") + cube("c3") + "</span>";
  }

  /* ---------- thinking box ---------- */
  var thinks = new Map();
  var seq = 0;

  function steps(text) {
    return String(text || "").split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function thinking(seg) {
    if (!seg.tid) seg.tid = "tk" + Date.now().toString(36) + (++seq);
    thinks.set(seg.tid, seg);
    var running = !seg.done;
    var list = steps(seg.text);
    var secs = running ? Math.max(0, Math.floor((Date.now() - (seg.started || Date.now())) / 1000)) : (seg.seconds || 1);
    var label = running
      ? '<span class="shimmer" style="' + phase(1800) + '">Thinking</span> <span class="think-time" data-since="' + (seg.started || Date.now()) + '">' + secs + "s</span>"
      : "Thought for " + secs + (secs === 1 ? " second" : " seconds");
    var peek = running && list.length ? list[list.length - 1].replace(/\s+/g, " ").slice(-160) : "";
    return '<div class="tool-card think' + (running ? " live" : "") + (seg.expanded ? "" : " closed") + '" data-toolcard="think">'
      + '<button class="tool-head" data-toggle-tool="think" data-think="' + seg.tid + '" aria-expanded="' + !!seg.expanded + '">'
      + '<span class="think-orb">' + cube("", running ? phase(3200) : "") + "</span>"
      + '<span class="tool-label">' + label + "</span>"
      + '<span class="tool-state">' + (list.length ? list.length + (list.length === 1 ? " step" : " steps") : "") + ' <span class="chev">⌄</span></span></button>'
      + (peek ? '<div class="think-peek"><bdi dir="ltr">' + esc(peek) + "</bdi></div>" : "")
      + '<div class="tool-body"><div class="think-scroll" data-tid="' + seg.tid + '"><ol>'
      + list.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("")
      + "</ol></div></div></div>";
  }

  function toggleThinking(tid) {
    var seg = thinks.get(tid);
    if (seg) seg.expanded = !seg.expanded;
  }

  /* keep the reader's place in the thought list across redraws */
  function redraw(el, html) {
    var pos = {};
    el.querySelectorAll(".think-scroll").forEach(function (n) { pos[n.dataset.tid] = n.scrollTop; });
    el.innerHTML = html;
    el.querySelectorAll(".think-scroll").forEach(function (n) { if (pos[n.dataset.tid]) n.scrollTop = pos[n.dataset.tid]; });
  }

  function waiting(text) {
    return '<div class="think-wait"><span class="think-orb">' + cube("", phase(3200)) + "</span>" + esc(text) + "</div>";
  }

  setInterval(function () {
    document.querySelectorAll(".think-time[data-since]").forEach(function (n) {
      n.textContent = Math.max(0, Math.floor((Date.now() - Number(n.dataset.since)) / 1000)) + "s";
    });
  }, 500);

  /* ---------- workspace ---------- */
  var dockQuery = window.matchMedia("(min-width: 901px)");
  /* build formats: a short name and a full brief, so small models know exactly what to make */
  var IDEAS = [
    ["🚀", "Landing page", "Build a landing page for [your product]. Sections: sticky nav with mobile menu, hero with two buttons, 3 feature cards, stats, pricing, FAQ, contact form and footer. Files: index.html, styles.css, app.js."],
    ["🖼️", "Portfolio", "Build a portfolio site for [name, job]. Sections: hero, about, project grid with filters, skills, contact form. Dark mode toggle. Files: index.html, styles.css, app.js."],
    ["🛍️", "Online shop", "Build a shop for [what you sell]: product grid with search and categories, product popup, cart with quantities and total, checkout form (demo). Files: index.html, styles.css, data.js, app.js."],
    ["📊", "Dashboard", "Build an analytics dashboard: stat cards, line and bar charts, sortable table, date filter, sidebar that becomes a menu on phones. Files: index.html, styles.css, app.js."],
    ["📱", "Web app", "Build a [to-do / notes / budget] app that feels like a phone app: add, edit, delete, search, saved data, bottom navigation. Files: index.html, styles.css, app.js."],
    ["🍽️", "Local business", "Build a website for [business name and type]: hero, services or menu with prices, gallery, opening hours, reviews, booking form, map section. Files: index.html, styles.css, app.js."],
    ["🎮", "Mini game", "Make a browser game: [idea]. Start screen, score, levels, restart, keyboard and touch controls. Files: index.html, styles.css, game.js."],
    ["🧊", "3D scene", "Build a 3D landing page with a floating hero scene that reacts to touch and mouse, as index.html, styles.css and app.js."],
  ];

  function home(recent) {
    return '<div class="home-hero" aria-hidden="true"><div class="home-ring"></div>' + cube("big", phase(12000)) + "</div>"
      + "<h2>Your workspace</h2><p>Files and live previews appear here as Claudia builds.</p>"
      + '<div class="home-grid">' + IDEAS.map(function (i, n) {
        return '<button data-idea="' + n + '"><b>' + i[0] + " " + i[1] + "</b><span>Start this build →</span></button>";
      }).join("") + "</div>"
      + '<div class="home-tools"><button data-pro="upload">⬆ Upload files</button><button data-pro="new">＋ New file</button></div>'
      + (recent.length ? '<div class="home-label">Recent builds</div>' + recent.map(function (r) {
        return '<button class="home-recent" data-chat="' + esc(r.id) + '"><span>' + esc(r.title) + "</span><small>" + r.count + (r.count === 1 ? " file" : " files") + "</small></button>";
      }).join("") : "")
      + '<button class="home-intro" data-intro>▶ Replay intro with sound</button>';
  }

  function stats(files) {
    if (!files.length) return "No files yet";
    var lines = 0, bytes = 0;
    files.forEach(function (f) { var c = f.code || ""; lines += c ? c.split("\n").length : 0; bytes += c.length; });
    return files.length + (files.length === 1 ? " file" : " files") + " · " + lines + " lines · " + (Math.max(1, Math.round(bytes / 102.4)) / 10) + " KB";
  }

  /* drag the left edge to resize; width is remembered */
  function setupPanel(panel, opts) {
    var KEY = "claudia_ws_width_v1";
    var grip = panel.querySelector("#ap-resize");
    function apply(w) { if (w) document.documentElement.style.setProperty("--ws-w", w + "px"); }
    function clampW(w) { return Math.round(Math.max(320, Math.min(window.innerWidth * 0.7, w))); }
    try { apply(Number(localStorage.getItem(KEY))); } catch (e) {}
    function save(w) { apply(w); try { localStorage.setItem(KEY, w); } catch (e) {} }
    grip.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      document.body.classList.add("ws-resizing");
      var move = function (ev) { save(clampW(window.innerWidth - ev.clientX)); };
      var up = function () {
        document.body.classList.remove("ws-resizing");
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("lostpointercapture", up);
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("lostpointercapture", up);
    });
    grip.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      save(clampW(panel.offsetWidth + (e.key === "ArrowLeft" ? 40 : -40)));
    });
    panel.querySelectorAll("[data-device]").forEach(function (b) {
      b.addEventListener("click", function () {
        panel.dataset.device = b.dataset.device;
        panel.querySelectorAll("[data-device]").forEach(function (o) { o.classList.toggle("on", o === b); });
      });
    });
    panel.querySelector("#ap-reload").addEventListener("click", opts.reload);
    panel.querySelector("#ap-expand").addEventListener("click", function () {
      var on = document.body.classList.toggle("ws-full");
      this.textContent = on ? "⤡" : "⤢";
    });
    panel.querySelector("#ap-home").addEventListener("click", function (e) {
      var idea = e.target.closest("[data-idea]");
      if (idea) return opts.idea(IDEAS[Number(idea.dataset.idea)][2]);
      var chat = e.target.closest("[data-chat]");
      if (chat) return opts.open(chat.dataset.chat);
      if (e.target.closest("[data-intro]") && window.ClaudiaIntro) window.ClaudiaIntro.play();
    });
  }

  root.ClaudiaStudio = {
    building: building, doneIcon: doneIcon, resetBuilds: function () { births.clear(); },
    thinking: thinking, toggleThinking: toggleThinking, redraw: redraw, waiting: waiting,
    /* The workspace stays closed until there is something to show or it is asked for. */
    docked: function () { return false; },
    onDockChange: function (fn) { dockQuery.addEventListener("change", fn); },
    home: home, formats: IDEAS, stats: stats, setupPanel: setupPanel,
  };
})(window);
