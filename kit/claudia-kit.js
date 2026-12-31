/* Claudia UI Kit behaviour. Everything is wired by attributes, no setup code needed. */
(function () {
  "use strict";
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  var saved = store("ck-theme");
  if (saved) document.documentElement.dataset.theme = saved;

  var toastEl, toastTimer;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "ck-toast";
      toastEl.setAttribute("role", "status");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  document.addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var t = e.target.closest(".nav-toggle");
    var links = document.querySelector(".nav-links");
    if (t && links) t.setAttribute("aria-expanded", String(links.classList.toggle("open")));
    else if (links && e.target.closest(".nav-links a")) links.classList.remove("open");

    if (e.target.closest("[data-theme-toggle]")) {
      var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store("ck-theme", next);
    }
    var open = e.target.closest("[data-open]");
    if (open) { var d = document.getElementById(open.dataset.open); if (d && d.showModal) d.showModal(); }
    if (e.target.closest("[data-close]") || e.target.matches("dialog.ck-modal")) {
      var dlg = e.target.closest("dialog"); if (dlg) dlg.close();
    }
    var say = e.target.closest("[data-toast]");
    if (say) toast(say.dataset.toast);
  });

  // forms marked data-demo validate, then confirm, without leaving the page
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f.hasAttribute("data-demo")) return;
    e.preventDefault();
    toast(f.dataset.demo || "Thanks! We got it.");
    f.reset();
  });

  function start() {
    var items = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) return items.forEach(function (n) { n.classList.add("in"); });
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } });
    }, { threshold: 0.12 });
    items.forEach(function (n) { io.observe(n); });
    document.querySelectorAll("[data-year]").forEach(function (n) { n.textContent = new Date().getFullYear(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.ClaudiaKit = { toast: toast };
})();
