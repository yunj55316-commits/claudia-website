/* Pro workspace: slide back, mobile gestures, editing, file tools, plugins and error fixing. */
(function (root) {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var app = root.ClaudiaApp;
  var panel = $("#artifact-panel");
  var phone = root.matchMedia("(max-width: 900px)");
  var PLUG_KEY = "claudia_plugins_v2", SLID_KEY = "claudia_ws_slid_v1";
  var catalog = null, errors = [], editing = null, drafts = {};

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  /* every plugin starts on; switching one off in Plugins is remembered */
  var picked = read(PLUG_KEY, null);

  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html) n.innerHTML = html;
    return n;
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function withCode() { return app.files().filter(function (f) { return f.code; }); }
  function snapshot() { return withCode().map(function (f) { return { path: f.path, lang: f.lang, code: f.code }; }); }

  /* ---------- file changes ---------- */
  function put(chat, path, code) {
    chat.removed = (chat.removed || []).filter(function (p) { return p !== path.toLowerCase(); });
    chat.workspaceFiles = root.ClaudiaWorkspace.merge(chat.workspaceFiles, [{ path: path, lang: path.split(".").pop().toLowerCase(), code: code }]);
  }
  function cleanName(name) {
    return String(name || "").trim().replace(/\\/g, "/").replace(/^(\.?\/)+/, "").replace(/\.\.\//g, "").replace(/[<>"'`|?*]/g, "").slice(0, 120);
  }
  async function newFile() {
    var name = cleanName(await root.ClaudiaDialog.prompt("New file name", withCode().length ? "page.html" : "index.html", { ok: "Create" }));
    if (!name) return;
    if (!/\.\w+$/.test(name)) name += ".html";
    if (app.files().some(function (f) { return f.path.toLowerCase() === name.toLowerCase(); })) return app.toast("That file already exists");
    var chat = app.ensureChat();
    chat.undo = snapshot();
    put(chat, name, /\.html?$/i.test(name)
      ? '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>New page</title>\n</head>\n<body>\n  <h1>Hello</h1>\n</body>\n</html>\n'
      : "/* " + name + " */\n");
    app.commit(name, "code");
    startEdit();
  }
  var picker = el("input", { type: "file", multiple: "", hidden: "", accept: ".html,.htm,.css,.js,.mjs,.json,.svg,.md,.txt,.ts,.tsx,.jsx,.py" });
  document.body.appendChild(picker);
  picker.addEventListener("change", function () {
    var list = Array.from(picker.files).filter(function (f) { return f.size <= 200000; });
    var skipped = picker.files.length - list.length;
    Promise.all(list.map(function (f) { return f.text().then(function (t) { return [cleanName(f.name), t]; }); })).then(function (files) {
      picker.value = "";
      files = files.filter(function (f) { return f[0] && f[1]; });
      if (!files.length) return app.toast("Nothing to add (files must be text, under 200 KB)");
      var chat = app.ensureChat();
      chat.undo = snapshot();
      files.forEach(function (f) { put(chat, f[0], f[1]); });
      app.commit(files[0][0]);
      app.toast(files.length + " file(s) added" + (skipped ? ", " + skipped + " too large" : ""));
    });
  });
  async function removeFile() {
    var f = app.selected(), chat = app.chat();
    if (!f || !chat || !(await root.ClaudiaDialog.confirm("Delete " + f.path + "?", { text: "You can bring it back with Undo.", ok: "Delete", danger: true }))) return;
    var key = f.path.toLowerCase();
    chat.undo = snapshot();
    chat.workspaceFiles = (chat.workspaceFiles || []).filter(function (x) { return x.path.toLowerCase() !== key; });
    chat.removed = (chat.removed || []).concat(key);
    stopEdit(false);
    app.commit("");
  }
  function undo() {
    var chat = app.chat();
    if (!chat || !chat.undo) return app.toast("Nothing to undo");
    var now = snapshot(), back = chat.undo;
    var keep = back.map(function (f) { return f.path.toLowerCase(); });
    stopEdit(false);
    chat.workspaceFiles = back;
    chat.removed = now.map(function (f) { return f.path.toLowerCase(); }).filter(function (p) { return keep.indexOf(p) < 0; });
    chat.undo = now;
    app.commit("");
    app.toast("Undone. Tap again to redo.");
  }

  /* ---------- editor ---------- */
  var area = el("textarea", { id: "pro-editor", spellcheck: "false", autocapitalize: "off", autocomplete: "off", "aria-label": "Edit file" });
  area.hidden = true;
  $(".ap-codewrap").appendChild(area);
  function draftKey(path) { var c = app.chat(); return (c ? c.id : "") + ":" + path; }
  function startEdit() {
    var f = app.selected();
    if (!f) return app.toast("Pick a file first");
    app.select(f, "code");
    editing = { path: f.path, key: draftKey(f.path), original: f.code || "" };
    area.value = drafts[editing.key] !== undefined ? drafts[editing.key] : editing.original;
    area.hidden = false;
    panel.classList.add("is-editing");
    if (!phone.matches) area.focus();
  }
  function stopEdit(keepDraft) {
    if (!editing) return;
    if (keepDraft && area.value !== editing.original) drafts[editing.key] = area.value;
    else delete drafts[editing.key];
    editing = null;
    area.hidden = true;
    panel.classList.remove("is-editing");
  }
  function saveEdit() {
    if (!editing) return;
    var path = editing.path, code = area.value;
    if (!code.trim()) return app.toast("File is empty. Use Delete to remove it.");
    var chat = app.ensureChat();
    chat.undo = snapshot();
    put(chat, path, code);
    stopEdit(false);
    app.commit(path);
    app.toast("Saved");
  }
  area.addEventListener("keydown", function (e) {
    if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); area.setRangeText("  ", area.selectionStart, area.selectionEnd, "end"); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveEdit(); }
    else if (e.key === "Escape") area.blur();
  });

  /* ---------- panel chrome ---------- */
  var back = el("button", { id: "pro-back", type: "button" });
  $(".ap-head").prepend(back);
  var bar = el("div", { class: "pro-bar" },
    '<button data-pro="edit" class="when-view">✏️ Edit</button>' +
    '<button data-pro="save" class="when-edit primary">✓ Save</button>' +
    '<button data-pro="cancel" class="when-edit">Cancel</button>' +
    '<button data-pro="polish" class="when-view">✨ Polish</button>' +
    '<button data-pro="new">＋ New</button><button data-pro="upload">⬆ Upload</button>' +
    '<button data-pro="undo">↶ Undo</button><button data-pro="delete">🗑 Delete</button>' +
    '<button data-pro="tools">🧰 Plugins</button>');
  $(".ap-head").after(bar);
  var errorBar = el("div", { class: "pro-errors", role: "alert" }, '<span></span><button data-pro="fix">Fix it</button><button data-pro="dismiss" aria-label="Dismiss">✕</button>');
  errorBar.hidden = true;
  $("#ap-body").after(errorBar);
  var chip = el("button", { class: "chip-plain", type: "button", "data-pro": "tools" }, "🧰 Tools <b></b>");
  $("#project-chip").after(chip);

  /* ---------- slide back ---------- */
  function setSlid(on) {
    document.body.classList.toggle("ws-slid", on);
    if (on) document.body.classList.remove("ws-full", "panel-open");
    write(SLID_KEY, on);
    sync();
  }
  function openWorkspace() {
    if (!phone.matches) { setSlid(false); if (panel.hidden) app.open(); return; }
    app.open();
  }
  function slideBack() {
    if (!phone.matches) return setSlid(true);
    // close first: the preview can add history entries of its own
    app.close();
    if (history.state && history.state.ws) history.back();
  }
  back.addEventListener("click", slideBack);
  root.addEventListener("popstate", function () { if (phone.matches && !panel.hidden) { stopEdit(true); app.close(); } });
  var wasOpen = false;
  new MutationObserver(function () {
    var open = phone.matches && !panel.hidden;
    // the phone's back button returns to the chat instead of leaving the site
    if (open && !wasOpen && !(history.state && history.state.ws)) history.pushState({ ws: 1 }, "");
    wasOpen = open;
    if (panel.hidden) stopEdit(true);
    sync();
  }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });

  function isClosed() { return phone.matches ? panel.hidden : document.body.classList.contains("ws-slid") || panel.hidden; }
  function toggle() { (isClosed() ? openWorkspace : slideBack)(); }

  var touch = null;
  document.addEventListener("touchstart", function (e) {
    touch = null;
    if (!phone.matches || e.touches.length !== 1 || !$("#overlay").hidden || document.body.classList.contains("sb-open")) return;
    var x = e.touches[0].clientX, y = e.touches[0].clientY;
    if (!panel.hidden && (x < 32 || e.target.closest(".ap-head"))) touch = { x: x, y: y, dir: 1 };
    else if (panel.hidden && x > root.innerWidth - 28) touch = { x: x, y: y, dir: -1 };
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    if (!touch) return;
    var dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
    if (dx * touch.dir > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) (touch.dir > 0 ? slideBack : openWorkspace)();
    touch = null;
  }, { passive: true });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
      e.preventDefault();
      toggle();
    }
  });
  // asking to see a file brings the workspace back
  document.addEventListener("click", function (e) {
    if (!phone.matches && e.target.closest("[data-open-artifact]")) setSlid(false);
    if (phone.matches && e.target.closest("#ap-home [data-idea]")) setTimeout(slideBack, 0);
  }, true);

  /* ---------- plugins and build formats ---------- */
  function loadCatalog() {
    if (catalog) return Promise.resolve(catalog);
    return fetch("/plugins/web-plugins.json").then(function (r) { return r.json(); }).then(function (d) { catalog = d.plugins; return catalog; });
  }
  function openTools() {
    var body = app.modal("Tools & plugins", '<div class="sb-empty">Loading…</div>');
    loadCatalog().then(function (list) {
      var groups = {};
      list.forEach(function (p) { (groups[p.tags] = groups[p.tags] || []).push(p); });
      body.innerHTML = '<div class="pro-label">Build formats</div><div class="pro-formats">' +
        root.ClaudiaStudio.formats.map(function (f, i) { return '<button data-format="' + i + '">' + f[0] + " " + esc(f[1]) + "</button>"; }).join("") +
        '</div><div class="pro-note">Plugins that are on are sent to Qwen or GLM with the correct links.</div>' +
        Object.keys(groups).map(function (g) {
          return '<div class="pro-label">' + esc(g) + "</div>" + groups[g].map(function (p) {
            return '<label class="pro-plug"><span class="ic">' + p.icon + "</span><span><b>" + esc(p.name) + "</b><small>" + esc(p.about) +
              '</small></span><input type="checkbox" value="' + p.id + '"' + (!picked || picked.indexOf(p.id) >= 0 ? " checked" : "") + "></label>";
          }).join("");
        }).join("");
      body.querySelectorAll("input").forEach(function (box) {
        box.addEventListener("change", function () {
          picked = Array.from(body.querySelectorAll("input:checked")).map(function (b) { return b.value; });
          write(PLUG_KEY, picked); sync();
        });
      });
      body.querySelectorAll("[data-format]").forEach(function (b) {
        b.addEventListener("click", function () {
          $("#overlay").hidden = true;
          if (phone.matches && !panel.hidden) slideBack();
          setTimeout(function () { app.fill(root.ClaudiaStudio.formats[b.dataset.format][2]); }, 60);
        });
      });
    }).catch(function () { body.innerHTML = '<div class="sb-empty">Could not load plugins.</div>'; });
  }

  function polish() {
    if (!withCode().length) return app.toast("Add or build some files first");
    if (phone.matches) slideBack();
    setTimeout(function () { app.ask("Polish my whole project: read every file, then fix the design, mobile layout and anything broken."); }, 60);
  }
  var actions = {
    polish: polish,
    edit: startEdit, save: saveEdit, cancel: function () { stopEdit(false); }, new: newFile,
    upload: function () { picker.click(); }, undo: undo, delete: removeFile, tools: openTools,
    dismiss: function () { errors = []; errorBar.hidden = true; },
    fix: function () {
      var text = "Fix these errors from the preview and send the complete corrected files:\n- " + errors.slice(0, 5).join("\n- ");
      actions.dismiss();
      if (phone.matches) slideBack();
      setTimeout(function () { app.ask(text); }, 60);
    }
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pro]");
    if (b && actions[b.dataset.pro]) actions[b.dataset.pro]();
  });

  /* ---------- messages from the preview ---------- */
  root.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || m.claudia !== 1 || e.source !== app.frame().contentWindow) return;
    if (m.type === "start") actions.dismiss();
    else if (m.type === "error") {
      if (errors.indexOf(m.message) < 0 && errors.length < 20) errors.push(m.message);
      errorBar.querySelector("span").textContent = "⚠ " + errors.length + (errors.length === 1 ? " error: " : " errors: ") + errors[errors.length - 1];
      errorBar.hidden = false;
    } else if (m.type === "nav") {
      var want = String(m.href).split(/[?#]/)[0].replace(/^(\.?\/)+/, "").toLowerCase();
      var pages = app.files().filter(function (f) { return /\.html?$/i.test(f.path); });
      var hit = !want || want === "." ? pages.filter(function (f) { return /index\.html?$/i.test(f.path); })[0]
        : pages.filter(function (f) { var p = f.path.toLowerCase(); return p === want || p === want + ".html" || p.split("/").pop() === want; })[0];
      if (hit) app.select(hit, "preview");
      else app.toast("No page called “" + (want || "home") + "” yet. Ask Claudia to create it.");
    }
  });

  function allOn() {
    if (picked) return;
    loadCatalog().then(function (list) { if (!picked) { picked = list.map(function (p) { return p.id; }); sync(); } }).catch(function () {});
  }

  function sync() {
    var f = app.selected();
    if (editing && (!f || f.path !== editing.path || draftKey(f.path) !== editing.key || !$("#ap-body").classList.contains("show-code"))) stopEdit(true);
    var count = withCode().length;
    var button = $("#btn-panel");
    button.querySelector("b").textContent = count || "";
    button.setAttribute("aria-expanded", String(!isClosed()));
    back.innerHTML = phone.matches ? "‹ Chat" : "Close ›";
    bar.classList.toggle("no-file", !f || panel.classList.contains("is-home"));
    chip.querySelector("b").textContent = (picked && picked.length) || "";
  }

  root.ClaudiaPro = { plugins: function () { return picked || undefined; }, sync: sync, toggle: toggle };
  phone.addEventListener("change", sync);
  if (!phone.matches && read(SLID_KEY, false)) setSlid(true);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  sync();
  allOn();
})(window);
