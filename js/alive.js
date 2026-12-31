/* Alive layer: slash commands, next-step chips, code colours, preview console and small touches. */
(function (root) {
  "use strict";
  var app = root.ClaudiaApp, studio = root.ClaudiaStudio;
  if (!app || !studio) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var calm = root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var input = $("#input"), composer = $("#composer"), sendBtn = $("#send-btn"), panel = $("#artifact-panel");
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html) n.innerHTML = html;
    return n;
  }
  function hasFiles() { return app.files().some(function (f) { return f.code; }); }

  /* ---------- slash commands ---------- */
  var ACTIONS = [
    ["✨", "Polish design", "Polish the design of this project: stronger hierarchy and spacing, better colors and type, hover states, gentle motion and good empty states. Keep every feature."],
    ["📱", "Mobile check", "Make this project work perfectly on phones: no horizontal scroll, 44px tap targets, a working mobile menu and readable text at 360px."],
    ["🐞", "Find and fix bugs", "Read every file, find bugs and broken links or buttons, explain the root causes briefly and send the corrected files."],
    ["➕", "Add a feature", "Suggest the most useful missing feature for this project, then build it."],
    ["🌙", "Add dark mode", "Add a dark mode with a toggle that remembers the choice and keeps good contrast."],
    ["🛠️", "Write a program", "Write a complete program that [what it should do]. Include every file, a README with run commands and error handling."],
  ];
  function commands() {
    var templates = studio.formats.map(function (f) { return [f[0], f[1], f[2]]; });
    // project actions only make sense once there is a project
    return hasFiles() ? ACTIONS.concat(templates) : templates.concat(ACTIONS.slice(-1));
  }
  var menu = el("div", { id: "slash-menu", role: "listbox", "aria-label": "Templates and actions" });
  menu.hidden = true;
  composer.parentNode.insertBefore(menu, composer);
  var found = [], active = 0;
  function closeMenu() { menu.hidden = true; input.removeAttribute("aria-activedescendant"); }
  function drawMenu() {
    menu.innerHTML = found.map(function (c, i) {
      return '<button type="button" role="option" id="sl' + i + '" data-i="' + i + '" aria-selected="' + (i === active) + '" class="' + (i === active ? "on" : "") + '"><i>' + c[0] + "</i><span><b>" + esc(c[1]) + "</b><small>" + esc(c[2]) + "</small></span></button>";
    }).join("");
    var on = menu.querySelector(".on");
    if (on) { on.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", on.id); }
  }
  function pick(i) {
    var c = found[i];
    if (!c) return;
    closeMenu();
    app.fill(c[2]);
    var at = input.value.indexOf("["), end = input.value.indexOf("]", at);
    if (at >= 0 && end > at) input.setSelectionRange(at, end + 1);
  }
  input.addEventListener("input", function () {
    var m = /^\/([\w -]*)$/.exec(input.value);
    if (!m) return closeMenu();
    var q = m[1].toLowerCase();
    found = commands().filter(function (c) { return (c[1] + " " + c[2]).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return (b[1].toLowerCase().indexOf(q) >= 0) - (a[1].toLowerCase().indexOf(q) >= 0); });
    active = 0;
    menu.hidden = !found.length;
    drawMenu();
  });
  // capture phase, so Enter picks a command instead of sending "/"
  document.addEventListener("keydown", function (e) {
    if (menu.hidden || e.target !== input) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { active = (active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length; drawMenu(); }
    else if (e.key === "Enter" || e.key === "Tab") pick(active);
    else if (e.key === "Escape") closeMenu();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  menu.addEventListener("mousedown", function (e) { e.preventDefault(); });
  menu.addEventListener("click", function (e) { var b = e.target.closest("[data-i]"); if (b) pick(Number(b.dataset.i)); });
  input.addEventListener("blur", closeMenu);

  /* ---------- next-step chips after a build ---------- */
  var next = el("div", { class: "next-steps", "aria-label": "Suggested next steps" }, ACTIONS.slice(0, 5).map(function (a, i) {
    return '<button type="button" data-next="' + i + '">' + a[0] + " " + esc(a[1]) + "</button>";
  }).join(""));
  next.hidden = true;
  composer.parentNode.insertBefore(next, composer);
  next.addEventListener("click", function (e) {
    var b = e.target.closest("[data-next]");
    if (b) app.fill(ACTIONS[Number(b.dataset.next)][2]);
  });
  function syncNext() {
    next.hidden = !(document.body.classList.contains("has-chat") && !sendBtn.classList.contains("stop") && !input.value && hasFiles());
  }

  /* ---------- message box: ideas as placeholder ---------- */
  var IDEAS = ["a landing page for a coffee roaster", "a habit tracker with streaks", "a 3D product showcase", "a Python script that sorts my downloads", "a snake game with power-ups", "a booking site for a barber"];
  var word = 0, pos = 0, hold = 0, erasing = false;
  function type() {
    var wait = 55;
    if (document.hidden || input.value || document.body.classList.contains("has-chat")) {
      input.placeholder = document.body.classList.contains("has-chat") ? "Ask for a change, or type / for ideas" : "What should we build?";
      wait = 900;
    } else {
      var w = IDEAS[word];
      if (hold > 0) { hold--; wait = 100; }
      else if (!erasing) { pos++; if (pos >= w.length) { erasing = true; hold = 22; } }
      else { pos -= 2; wait = 25; if (pos <= 0) { pos = 0; erasing = false; word = (word + 1) % IDEAS.length; } }
      input.placeholder = "Build " + w.slice(0, pos);
    }
    setTimeout(type, wait);
  }
  if (!calm) type();

  /* ---------- jump to latest ---------- */
  var scroller = $("#chat-scroll");
  var down = el("button", { type: "button", id: "jump-down", "aria-label": "Jump to latest message", title: "Jump to latest" }, "↓");
  down.hidden = true;
  $("#composer-zone").appendChild(down);
  function syncDown() { down.hidden = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 240; }
  scroller.addEventListener("scroll", syncDown, { passive: true });
  down.addEventListener("click", function () { scroller.scrollTo({ top: scroller.scrollHeight, behavior: calm ? "auto" : "smooth" }); });

  /* ---------- code view: line numbers and colours ---------- */
  var pre = $("#ap-code"), code = pre.querySelector("code");
  var gutter = el("span", { class: "gutter", "aria-hidden": "true" });
  pre.insertBefore(gutter, code);
  var TOKEN = /(<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(?:^|[^:\\"'])\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(<\/?[a-zA-Z][\w-]*|\/?>)|\b(const|let|var|function|return|if|else|for|while|class|new|async|await|import|export|from|def|try|catch|throw|this|true|false|null|None|True|False)\b|\b(\d+(?:\.\d+)?(?:px|rem|em|%|s|ms|vh|vw)?)\b/g;
  function colour(src) {
    var out = "", last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(src))) {
      var kind = m[1] ? "c" : m[2] ? "s" : m[3] ? "t" : m[4] ? "k" : "n";
      out += esc(src.slice(last, m.index)) + '<span class="hl-' + kind + '">' + esc(m[0]) + "</span>";
      last = TOKEN.lastIndex;
    }
    return out + esc(src.slice(last));
  }
  var painter = new MutationObserver(paintCode);
  function paintCode() {
    painter.disconnect();
    var src = code.textContent;
    var lines = src.split("\n").length;
    gutter.textContent = Array.from({ length: Math.min(lines, 5000) }, function (_, i) { return i + 1; }).join("\n");
    // very large files stay plain so the panel never stalls
    if (src.length < 120000) code.innerHTML = colour(src);
    painter.observe(code, { childList: true, characterData: true, subtree: true });
  }
  paintCode();

  /* ---------- preview console and full-tab preview ---------- */
  var status = $("#ap-status"), logs = [];
  var consoleBtn = el("button", { type: "button", id: "ap-console-btn", "aria-expanded": "false", title: "Preview console" }, "Console <b></b>");
  var popBtn = el("button", { type: "button", id: "ap-pop", title: "Open preview in a new tab", "aria-label": "Open preview in a new tab" }, "↗");
  status.insertBefore(consoleBtn, $("#ap-expand"));
  status.insertBefore(popBtn, $("#ap-expand"));
  var drawer = el("div", { id: "ap-console", role: "log" });
  drawer.hidden = true;
  status.parentNode.insertBefore(drawer, status);
  function drawLogs() {
    consoleBtn.querySelector("b").textContent = logs.length || "";
    consoleBtn.classList.toggle("bad", logs.some(function (l) { return l.level === "error"; }));
    if (drawer.hidden) return;
    drawer.innerHTML = logs.length ? logs.map(function (l) { return '<div class="' + l.level + '">' + esc(l.text) + "</div>"; }).join("") : '<div class="muted">Nothing logged yet. Messages from the preview show up here.</div>';
    drawer.scrollTop = drawer.scrollHeight;
  }
  consoleBtn.addEventListener("click", function () {
    drawer.hidden = !drawer.hidden;
    consoleBtn.setAttribute("aria-expanded", String(!drawer.hidden));
    drawLogs();
  });
  root.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || m.claudia !== 1 || e.source !== app.frame().contentWindow) return;
    if (m.type === "start") logs = [];
    else if (m.type === "log" || m.type === "error") logs.push({ level: m.type === "error" ? "error" : ["warn", "info", "log"].indexOf(m.level) >= 0 ? m.level : "log", text: String(m.message).slice(0, 400) });
    else return;
    if (logs.length > 200) logs.shift();
    drawLogs();
  });
  popBtn.addEventListener("click", function () {
    var doc = app.frame().srcdoc;
    if (!doc) return app.toast("Open a preview first");
    // the built page stays inside a sandboxed frame, so it can never touch your account
    var page = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preview</title>'
      + '<iframe sandbox="allow-scripts allow-forms allow-modals allow-popups" style="position:fixed;inset:0;width:100%;height:100%;border:0;background:#fff" srcdoc="' + esc(doc) + '"></iframe>';
    var url = URL.createObjectURL(new Blob([page], { type: "text/html" }));
    root.open(url, "_blank", "noopener");
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  });

  /* ---------- a small celebration when a build lands ---------- */
  function burst() {
    if (calm) return;
    var box = composer.getBoundingClientRect();
    for (var i = 0; i < 26; i++) {
      var bit = el("i", { class: "spark", "aria-hidden": "true" });
      bit.style.cssText = "left:" + (box.left + box.width / 2) + "px;top:" + box.top + "px;--x:" + Math.round((Math.random() - 0.5) * box.width) + "px;--y:" + Math.round(-40 - Math.random() * 160) + "px;background:" + ["#d97757", "#785ee8", "#e58fb1", "#f3c46b"][i % 4];
      document.body.appendChild(bit);
      setTimeout(bit.remove.bind(bit), 1100);
    }
  }
  var wasBusy = false, before = "";
  function signature() { return app.files().map(function (f) { return f.path + (f.code || "").length; }).join("|"); }
  new MutationObserver(function () {
    var busy = sendBtn.classList.contains("stop");
    if (busy && !wasBusy) before = signature();
    if (!busy && wasBusy && signature() !== before) { burst(); app.toast("Build ready in your workspace"); }
    wasBusy = busy;
    syncNext();
  }).observe(sendBtn, { attributes: true, attributeFilter: ["class", "hidden"] });
  new MutationObserver(syncNext).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(function () { syncNext(); syncDown(); }).observe($("#messages"), { childList: true, subtree: true });
  input.addEventListener("input", syncNext);

  /* cards follow the pointer with a soft light */
  document.addEventListener("pointermove", function (e) {
    var c = e.target.closest && e.target.closest(".home-grid button, .starters button");
    if (!c) return;
    var r = c.getBoundingClientRect();
    c.style.setProperty("--mx", (e.clientX - r.left) + "px");
    c.style.setProperty("--my", (e.clientY - r.top) + "px");
  }, { passive: true });
  syncNext();
})(window);
