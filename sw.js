/* super aii service worker: keeps the app installable and serves a fast shell. */
const CACHE = "super-aii-v16";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/css/flow.css", "/css/scene.css", "/css/alive.css", "/css/open.css", "/css/next.css", "/css/cosmos.css", "/js/cosmos/stage.js", "/js/cosmos/galaxy.js", "/js/cosmos/core.js", "/js/cosmos/debris.js", "/js/cosmos/effects.js", "/js/cosmos/shaders.js", "/js/agent.js", "/js/alive.js", "/js/next.js", "/js/scene3d.js", "/js/dialog.js"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API calls or the live chat stream.
  if (url.pathname.startsWith("/api/") || url.pathname === "/health" || url.pathname === "/sw.js") return;
  // Static assets: network first, cache fallback (so updates show at once).
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && (url.pathname === "/" || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/sdk/") || url.pathname.startsWith("/js/") || url.pathname.startsWith("/css/") || url.pathname.startsWith("/intro/") || url.pathname.startsWith("/studio") || url.pathname.startsWith("/kit/") || url.pathname.startsWith("/plugins/"))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/")))
  );
});
