/* Builds the sandboxed preview document. The preview must never navigate to the Claudia site itself. */
(function (root) {
  "use strict";
  var KIT = ["claudia-kit.css", "claudia-kit.js"];
  var kit = {};
  var ready = Promise.all(KIT.map(function (name) {
    return fetch("/kit/" + name).then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) { kit[name] = t; }).catch(function () {});
  }));

  /* Runs inside the preview before the page's own scripts. */
  function guard() {
    var send = function (m) { m.claudia = 1; try { parent.postMessage(m, "*"); } catch (e) {} };
    var report = function (text) { send({ type: "error", message: String(text).slice(0, 400) }); };
    send({ type: "start" });
    // sandboxed pages have no storage; give them an in-memory one so apps do not crash
    ["localStorage", "sessionStorage"].forEach(function (key) {
      try { window[key].getItem("x"); } catch (e) {
        var data = {};
        Object.defineProperty(window, key, { configurable: true, value: {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
          setItem: function (k, v) { data[k] = String(v); },
          removeItem: function (k) { delete data[k]; },
          clear: function () { data = {}; }
        } });
      }
    });
    window.addEventListener("error", function (e) {
      if (e.message) report(e.message);
    });
    window.addEventListener("unhandledrejection", function (e) { report("Unhandled promise: " + ((e.reason && e.reason.message) || e.reason)); });
    ["log", "info", "warn"].forEach(function (level) {
      var real = console[level], sent = 0;
      console[level] = function () {
        if (sent++ < 200) send({ type: "log", level: level, message: Array.prototype.map.call(arguments, function (a) {
          try { return typeof a === "object" ? JSON.stringify(a) : String(a); } catch (e) { return String(a); }
        }).join(" ").slice(0, 400) });
        real.apply(console, arguments);
      };
    });
    var log = console.error;
    console.error = function () { report(Array.prototype.join.call(arguments, " ")); log.apply(console, arguments); };
    // window listeners run after the page's own handlers, so single-page routers keep working
    window.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest("a[href]");
      if (!a || e.defaultPrevented) return;
      var href = a.getAttribute("href") || "";
      if (href.charAt(0) === "#") {
        e.preventDefault();
        if (href.length > 1) location.replace("about:srcdoc" + href);
        else window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (/^(https?:)?\/\//i.test(href)) { a.target = "_blank"; a.rel = "noopener"; }
      else if (!/^(mailto|tel|sms|data|blob|javascript):/i.test(href)) {
        e.preventDefault();
        send({ type: "nav", href: href });
      }
    });
    window.addEventListener("submit", function (e) { if (!e.defaultPrevented) e.preventDefault(); });
  }
  var GUARD = "<script>(" + guard.toString() + ")()<\/script>";

  function base(p) { return String(p || "").split("/").pop(); }
  function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  // matches href="name", "./name", "/assets/name?v=2" but not external URLs or "other-name"
  function ref(name) { return "[\"'](?!(?:https?:)?//)(?:[^\"'>]*/)?" + reEsc(name) + "(?:\\?[^\"']*)?[\"']"; }

  function assets(files) {
    var list = (files || []).filter(function (f) { return f.code; });
    var have = list.map(function (f) { return base(f.path).toLowerCase(); });
    KIT.forEach(function (name) { if (kit[name] && have.indexOf(name) < 0) list.push({ path: name, code: kit[name] }); });
    return list;
  }

  /* Files for the zip: add the kit when the project links to it. */
  function withKit(files) {
    var all = files.map(function (f) { return f.code; }).join("\n");
    var have = files.map(function (f) { return base(f.path).toLowerCase(); });
    return files.concat(KIT.filter(function (n) { return kit[n] && have.indexOf(n) < 0 && all.indexOf(n) >= 0; })
      .map(function (n) { return { path: n, code: kit[n] }; }));
  }

  function build(item, files) {
    var html = String(item.code || ""), late = [];
    assets(files).forEach(function (f) {
      var name = base(f.path);
      if (!name || /\.html?$/i.test(name) || f.path === item.path) return;
      if (/\.css$/i.test(name)) {
        html = html.replace(new RegExp("<link\\b[^>]*href=" + ref(name) + "[^>]*>", "gi"), function () {
          return "<style>\n" + f.code.replace(/<\/style/gi, "<\\/style") + "\n</style>";
        });
      } else if (/\.m?js$/i.test(name)) {
        html = html.replace(new RegExp("<script\\b[^>]*src=" + ref(name) + "[^>]*>\\s*<\\/script>", "gi"), function (tag) {
          var module = /type\s*=\s*["']module/i.test(tag);
          var code = "<script" + (module ? " type=\"module\"" : "") + ">\n" + f.code.replace(/<\/script/gi, "<\\/script") + "\n<\/script>";
          if (!module && /\sdefer\b/i.test(tag)) { late.push(code); return ""; }
          return code;
        });
      } else if (/\.svg$/i.test(name)) {
        html = html.replace(new RegExp("(\\bsrc=)" + ref(name), "gi"), function (m, attr) {
          return attr + "\"data:image/svg+xml," + encodeURIComponent(f.code) + "\"";
        });
      }
    });
    if (late.length) {
      var at = html.toLowerCase().lastIndexOf("</body>");
      html = at < 0 ? html + late.join("") : html.slice(0, at) + late.join("") + html.slice(at);
    }
    var head = /<head\b[^>]*>/i.exec(html) || /<!doctype[^>]*>/i.exec(html);
    var cut = head ? head.index + head[0].length : 0;
    return html.slice(0, cut) + GUARD + html.slice(cut);
  }

  root.ClaudiaPreview = { build: build, withKit: withKit, ready: ready };
})(window);
