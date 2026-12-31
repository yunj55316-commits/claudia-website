/* The agent timeline: shows the real stages of a build (from the server) and the files being written. */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var cards = new Map(), seq = 0;

  function update(msg, ev) {
    var list = msg.agent || (msg.agent = []);
    if (!msg.agentId) { msg.agentId = "ag" + Date.now().toString(36) + (++seq); msg.agentStart = Date.now(); }
    var step = list.filter(function (s) { return s.id === ev.id; })[0];
    if (!step) { step = { id: ev.id, born: Date.now() }; list.push(step); }
    step.state = ev.state; step.label = ev.label; step.detail = ev.detail || ""; step.notes = ev.notes || null;
  }

  /* the reply ended: nothing may stay spinning */
  function settle(msg) {
    if (!msg || !msg.agent) return;
    msg.agent.forEach(function (s) { if (s.state === "active") { s.state = "warn"; s.detail = "Stopped"; } });
    if (!msg.agentSecs) msg.agentSecs = Math.max(1, Math.round((Date.now() - msg.agentStart) / 1000));
  }

  function filesOf(msg) {
    var map = new Map();
    (msg.segs || []).forEach(function (s) {
      if (s.t === "artifact") map.set(s.path, { path: s.path, code: s.code || "", open: false });
      if (s.t === "text" && s.text && root.ClaudiaWorkspace) {
        root.ClaudiaWorkspace.parse(s.text).parts.forEach(function (p) {
          if (p.type === "file") map.set(p.file.path, p.file);
        });
      }
    });
    return Array.from(map.values());
  }

  function item(state, label, detail, extra, fresh) {
    var mark = state === "done" ? "✓" : state === "warn" ? "!" : "";
    return '<li class="' + state + (fresh ? " fresh" : "") + '"><i aria-hidden="true">' + mark + "</i><div><b>" + esc(label) + "</b>"
      + (detail ? "<small>" + esc(detail) + "</small>" : "") + (extra || "") + "</div></li>";
  }

  function render(msg, streaming) {
    if (!msg.agent || !msg.agent.length) return "";
    cards.set(msg.agentId, msg);
    var files = filesOf(msg), rows = [], now = Date.now();
    var fileList = files.length ? '<ul class="agent-files">' + files.map(function (f) {
      var lines = String(f.code || "").split("\n").length;
      return "<li class=\"" + (f.open && streaming ? "writing" : "") + '"><span>' + esc(f.path) + "</span><em>" + lines + (lines === 1 ? " line" : " lines") + "</em></li>";
    }).join("") + "</ul>" : "";
    msg.agent.forEach(function (s) {
      var label = s.label, detail = s.detail;
      var writing = s.id === "work" && s.state === "active" && files.length;
      if (writing) label = "Writing files";
      rows.push(item(s.state, label, detail, s.id === "work" ? fileList
        : s.notes ? '<ul class="agent-notes">' + s.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" : "",
        streaming && now - s.born < 450));
    });
    var active = msg.agent.filter(function (s) { return s.state === "active"; }).pop();
    var warned = msg.agent.length && msg.agent[msg.agent.length - 1].state === "warn";
    var title = streaming ? (active && active.id === "work" && files.length ? "Writing " + files[files.length - 1].path : (active ? active.label : "Working"))
      : (warned ? "Finished with notes" : "Finished") + " · " + msg.agent.length + " steps" + (files.length ? " · " + files.length + (files.length === 1 ? " file" : " files") : "");
    var open = msg.agentOpen === undefined ? streaming : msg.agentOpen;
    var secs = streaming ? Math.floor((now - msg.agentStart) / 1000) : (msg.agentSecs || 0);
    return '<div class="agent-card' + (streaming ? " live" : "") + (open ? " open" : "") + '" data-agent="' + msg.agentId + '">'
      + '<button type="button" class="agent-head" aria-expanded="' + open + '"><span class="agent-orb" aria-hidden="true"></span>'
      + '<span class="agent-title" role="status">' + esc(title) + "</span>"
      + '<span class="agent-time"' + (streaming ? ' data-agent-since="' + msg.agentStart + '"' : "") + ">" + (secs ? secs + "s" : "") + "</span>"
      + '<span class="agent-chev" aria-hidden="true">⌄</span></button>'
      + '<div class="agent-body"><div><ol class="agent-steps">' + rows.join("") + "</ol></div></div></div>";
  }

  document.addEventListener("click", function (e) {
    var head = e.target.closest && e.target.closest(".agent-head");
    if (!head) return;
    var card = head.parentNode, open = card.classList.toggle("open");
    head.setAttribute("aria-expanded", String(open));
    var msg = cards.get(card.dataset.agent);
    if (msg) msg.agentOpen = open;
  });

  setInterval(function () {
    document.querySelectorAll("[data-agent-since]").forEach(function (n) {
      n.textContent = Math.floor((Date.now() - Number(n.dataset.agentSince)) / 1000) + "s";
    });
  }, 500);

  // a soft light that follows the pointer across the quick-start cards
  document.addEventListener("pointermove", function (e) {
    var b = e.target.closest && e.target.closest(".starters button, .home-grid button");
    if (!b) return;
    var r = b.getBoundingClientRect();
    b.style.setProperty("--mx", e.clientX - r.left + "px");
    b.style.setProperty("--my", e.clientY - r.top + "px");
  }, { passive: true });

  root.ClaudiaAgent = { update: update, settle: settle, render: render };
})(window);
