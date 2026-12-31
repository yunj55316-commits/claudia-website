/* Studio extras: 3D building scene, thinking box and the always-open workspace. */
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
    var last = file.code.trimEnd().split("\n").pop() || "";
    return '<div class="build-card" role="status" aria-label="Building ' + esc(file.path) + '">'
      + '<div class="build-stage" aria-hidden="true"><div class="build-world" style="' + phase(9000) + '">'
      + '<div class="ground"></div>' + floors
      + '<div class="ghost" style="--i:' + want + ";" + phase(1400) + '"></div>'
      + '<div class="crane" style="' + phase(4200) + '"><b></b></div>'
      + "</div></div>"
      + '<div class="build-info"><div class="build-title"><span class="shimmer" style="' + phase(1800) + '">Building</span> ' + esc(file.path) + "</div>"
      + '<div class="build-sub">' + lines + " lines · " + want + (want === 1 ? " floor" : " floors") + "</div>"
      + '<code class="build-line">' + esc(last.trim().slice(0, 90)) + "</code></div></div>";
  }

  function doneIcon() {
    return '<span class="mini-tower" aria-hidden="true">' + cube("c1") + cube("c2") + cube("c3") + "</span>";
  }

  /* ---------- thinking box ---------- */
  var thinks = new Map();
  var seq = 0;

  function steps(text) {
    var out = [];
    String(text || "").split(/\n\s*\n/).forEach(function (block) {
      block = block.trim();
      // one very long paragraph reads better as a few shorter thoughts
      while (block.length > 420) {
        var cut = block.slice(0, 420).lastIndexOf(". ");
        if (cut < 120) break;
        out.push(block.slice(0, cut + 1));
        block = block.slice(cut + 2).trim();
      }
      if (block) out.push(block);
    });
    return out;
  }

  /* a short headline for each thought, with the rest underneath */
  function headline(step) {
    var flat = step.replace(/[*_`#>]+/g, "").replace(/\s+/g, " ").trim();
    var m = /^(.{12,80}?[.:?!])(\s|$)/.exec(flat);
    var head = m ? m[1].replace(/[.:]$/, "") : flat.slice(0, 72) + (flat.length > 72 ? "…" : "");
    var rest = m ? flat.slice(m[0].length) : (flat.length > 72 ? flat : "");
    return { head: head, rest: rest };
  }

  function thinking(seg) {
    if (!seg.tid) seg.tid = "tk" + Date.now().toString(36) + (++seq);
    thinks.set(seg.tid, seg);
    var running = !seg.done;
    var list = steps(seg.text);
    var secs = running ? Math.max(0, Math.floor((Date.now() - (seg.started || Date.now())) / 1000)) : (seg.seconds || 1);
    var label = running
      ? '<span class="shimmer" style="' + phase(1800) + '">Thinking it through</span>'
      : "Thought for " + secs + (secs === 1 ? " second" : " seconds");
    var count = list.length ? list.length + (list.length === 1 ? " thought" : " thoughts") : "Reading your request";
    var clock = running ? '<span class="think-time" data-since="' + (seg.started || Date.now()) + '">' + secs + "s</span>" : "";
    var live = "";
    if (running && list.length) {
      live = '<ul class="think-live">' + list.slice(-3).map(function (s, i, a) {
        var last = i === a.length - 1;
        var text = last ? s.replace(/\s+/g, " ").slice(-170) : headline(s).head;
        return '<li class="' + (last ? "now" : "") + '"><bdi dir="ltr">' + esc(text) + "</bdi></li>";
      }).join("") + "</ul>";
    }
    return '<div class="tool-card think' + (running ? " live" : "") + (seg.expanded ? "" : " closed") + '" data-toolcard="think">'
      + '<button class="tool-head" data-toggle-tool="think" data-think="' + seg.tid + '" aria-expanded="' + (!seg.expanded ? "true" : "false") + '">'
      + '<span class="think-orb">' + cube("", running ? phase(3200) : "") + "</span>"
      + '<span class="think-title"><span class="tool-label">' + label + "</span><small>" + count + "</small></span>"
      + '<span class="tool-state">' + clock + '<span class="chev">⌄</span></span></button>'
      + live
      + '<div class="tool-body"><div class="think-scroll" data-tid="' + seg.tid + '"><ol class="think-line">'
      + list.map(function (s) {
        var h = headline(s);
        return "<li><b>" + esc(h.head) + "</b>" + (h.rest ? "<p>" + esc(h.rest) + "</p>" : "") + "</li>";
      }).join("")
      + "</ol></div></div></div>";
  }

  /* Think → Build → Finish tracker above a reply that is still streaming */
  function progress(msg) {
    var segs = (msg && msg.segs) || [];
    var thought = false, files = 0, open = false;
    segs.forEach(function (s) {
      if (s.t === "think") thought = true;
      if (s.t === "artifact") files++;
      if (s.t === "text" && s.text && root.ClaudiaWorkspace) {
        root.ClaudiaWorkspace.parse(s.text).parts.forEach(function (p) {
          if (p.type === "file") { files++; if (p.file.open) open = true; }
        });
      }
    });
    if (!thought && !files) return "";
    var at = !files ? 0 : open ? 1 : 2;
    var names = ["Think", "Build", "Finish"];
    var notes = ["Planning the approach", "Writing file " + files, files + (files === 1 ? " file written" : " files written")];
    return '<div class="flow-steps" role="status">' + names.map(function (n, i) {
      return '<span class="' + (i < at ? "done" : i === at ? "on" : "") + '"><i>' + (i < at ? "✓" : i + 1) + "</i>" + n + "</span>";
    }).join("<em></em>") + '<small>' + notes[at] + "</small></div>";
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
    return '<div class="think-wait"><span class="think-orb">' + cube("", phase(3200)) + "</span>"
      + '<span class="shimmer" style="' + phase(1800) + '">' + esc(text) + "</span>"
      + '<span class="wait-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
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

  var CARD = [
    ["Hero, pricing, FAQ", "#f6a27a"], ["Projects and contact", "#c8a2f0"], ["Cart and checkout", "#f29cb8"], ["Charts and tables", "#8fc1f5"],
    ["Feels like a phone app", "#8fd6bd"], ["Menu, hours, booking", "#f3c46b"], ["Levels and high score", "#b7d36f"], ["Floating 3D hero", "#9fb0ff"],
  ];

  function home(recent) {
    return '<div class="home-head"><div class="home-hero" aria-hidden="true"><div class="home-ring"></div>' + cube("big", phase(12000)) + "</div>"
      + "<h2>What will we make?</h2><p>Pick a starting point. Files and a live preview appear here as Claudia builds.</p></div>"
      + (recent.length ? '<div class="home-label">Jump back in</div><div class="home-recents">' + recent.map(function (r) {
        return '<button class="home-recent" data-chat="' + esc(r.id) + '"><span>' + esc(r.title) + "</span><small>" + r.count + (r.count === 1 ? " file" : " files") + " →</small></button>";
      }).join("") + "</div>" : "")
      + '<div class="home-label">Start a build</div><div class="home-grid">' + IDEAS.map(function (i, n) {
        return '<button data-idea="' + n + '" style="--tint:' + CARD[n][1] + ";--n:" + n + '"><i aria-hidden="true">' + i[0] + "</i><b>" + i[1] + "</b><span>" + CARD[n][0] + "</span></button>";
      }).join("") + "</div>"
      + '<div class="home-tools"><button data-pro="upload">⬆ Upload files</button><button data-pro="new">＋ New file</button><button class="home-intro" data-intro>▶ Replay intro</button></div>';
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
    docked: function () { return dockQuery.matches; },
    onDockChange: function (fn) { dockQuery.addEventListener("change", fn); },
    home: home, progress: progress, formats: IDEAS, stats: stats, setupPanel: setupPanel,
  };
})(window);
