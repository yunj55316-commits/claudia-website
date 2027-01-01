/* Plays the opening cutscene on the first visit.
   Replay any time with window.ClaudiaIntro.play() or ?intro=1. */
(function () {
  var KEY = "claudia_intro_seen_v1";
  var THREE_URLS = [
    "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js",
    "https://unpkg.com/three@0.188.0/build/three.module.js",
  ];
  var busy = false;

  function seen() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  function mark() { try { localStorage.setItem(KEY, "1"); } catch (e) {} }

  async function loadThree() {
    for (var i = 0; i < THREE_URLS.length; i++) {
      try { return await import(THREE_URLS[i]); } catch (e) { /* try the next CDN */ }
    }
    throw new Error("Three.js could not be loaded");
  }

  async function play() {
    if (busy) return;
    busy = true;
    var cover = document.createElement("div");
    cover.className = "cc-cover";
    cover.style.cssText = "position:fixed;inset:0;z-index:2147482999;background:#0b0810;color:#e9c9bd;display:grid;place-items:center;font:14px system-ui";
    cover.textContent = "Opening the workspace…";
    document.body.appendChild(cover);
    try {
      var timeout = new Promise(function (_, no) { setTimeout(function () { no(new Error("timeout")); }, 8000); });
      var loaded = await Promise.race([Promise.all([loadThree(), import("/intro/cutscene.js")]), timeout]);
      loaded[1].playCutscene(loaded[0], { onDone: function () { busy = false; mark(); } });
    } catch (e) {
      busy = false;
      console.warn("Intro skipped:", e);
    }
    cover.remove();
  }

  window.ClaudiaIntro = { play: play };
  var forced = /[?&]intro=1/.test(location.search);
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (forced || (!seen() && !reduced)) play();
})();
