/**
 * Claudia local host — serves the site the same way Vercel does:
 * static files from the project root, rewrites from vercel.json, and every
 * api/*.js file as a serverless-style handler (req, res).
 *
 *   node server.cjs            -> http://127.0.0.1:8787
 *   PORT=9000 node server.cjs
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || process.env.CLAUDIA_PORT || "8787", 10);
const HOST = process.env.HOST || "127.0.0.1";

/* ---------- load .env / .env.local (same keys Vercel would have) ---------- */
for (const name of [".env", ".env.local"]) {
  const file = path.join(ROOT, name);
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

/* ---------- routing table from vercel.json rewrites ---------- */
let REWRITES = [];
try {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  REWRITES = (cfg.rewrites || []).map((r) => ({ re: sourceToRegex(r.source), destination: r.destination }));
} catch (e) { console.warn("vercel.json:", e.message); }

function sourceToRegex(src) {
  // "/api/auth/:action" -> ^/api/auth/([^/]+)$ ; "(.*)" -> (.*)
  let out = "";
  for (let i = 0; i < src.length;) {
    if (src[i] === ":") {
      const m = /^:([A-Za-z0-9_]+)/.exec(src.slice(i));
      if (m) { out += "([^/]+)"; i += m[0].length; continue; }
    }
    if (src.slice(i, i + 4) === "(.*)") { out += "(.*)"; i += 4; continue; }
    out += "\\^$.|?*+()[]{}".includes(src[i]) ? "\\" + src[i] : src[i];
    i++;
  }
  return new RegExp("^" + out + "$");
}

/* returns { pathname, search } after applying the first matching rewrite */
function rewrite(pathname, search) {
  for (const r of REWRITES) {
    if (!r.re.test(pathname)) continue;
    let i = 0;
    let dest = r.destination.replace(/:([A-Za-z0-9_]+)/g, (all, name) => {
      const m = r.re.exec(pathname);
      return m && m[++i] !== undefined ? m[i] : all;
    });
    const q = dest.indexOf("?");
    if (q < 0) return { pathname: dest, search };
    const added = dest.slice(q + 1);
    return { pathname: dest.slice(0, q), search: added ? (search ? added + "&" + search.slice(1) : "?" + added) : search };
  }
  return { pathname, search };
}

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8", ".xml": "application/xml", ".map": "application/json",
};

function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({ "Content-Type": type || "text/plain; charset=utf-8", "Cache-Control": "no-store" }, extra || {}));
  res.end(body);
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/") rel = "/index.html";
  // hide server + dotfiles
  if (rel.split("/").some((s) => s.startsWith(".") || s === "node_modules" || s === "server.cjs")) return send(res, 404, "Not found");
  let file = path.join(ROOT, rel);
  if (!path.resolve(file).startsWith(path.resolve(ROOT))) return send(res, 403, "Forbidden");
  let st;
  try {
    st = fs.statSync(file);
    if (st.isDirectory()) {
      const idx = path.join(file, "index.html");
      if (fs.existsSync(idx)) { file = idx; st = fs.statSync(file); } else return send(res, 404, "Not found");
    }
  } catch (e) { return send(res, 404, "Not found"); }
  const ext = path.extname(file).toLowerCase();
  const etag = '"' + st.size + "-" + Math.round(st.mtimeMs) + '"';
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Content-Length": st.size,
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=60",
    "ETag": etag,
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}

/* ---------- API handlers (run in-process like Vercel functions) ---------- */
const apiCache = new Map();
function loadHandler(file) {
  if (apiCache.has(file)) return apiCache.get(file);
  delete require.cache[require.resolve(file)];
  const mod = require(file);
  const fn = typeof mod === "function" ? mod : (mod && mod.default) || null;
  apiCache.set(file, fn);
  return fn;
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(undefined);
      try { resolve(JSON.parse(raw)); } catch (e) { resolve(raw); }
    });
    req.on("error", () => resolve(undefined));
  });
}

async function handleApi(req, res, pathname, search) {
  const apiRel = pathname.replace(/^\/api\//, "");
  const file = path.join(ROOT, "api", apiRel.replace(/[^A-Za-z0-9_\/-]/g, "") + ".js");
  if (!path.resolve(file).startsWith(path.join(ROOT, "api")) || !fs.existsSync(file)) return send(res, 404, JSON.stringify({ error: "Unknown API route" }), "application/json");
  if (!/^(GET|HEAD|OPTIONS)$/.test(req.method)) req.body = await readBody(req);
  req.query = Object.fromEntries(new URLSearchParams(search));
  try {
    const fn = loadHandler(file);
    if (!fn) return send(res, 500, JSON.stringify({ error: "Handler not exported" }), "application/json");
    await fn(req, res);
    if (!res.writableEnded) res.end();
  } catch (e) {
    console.error("[api]", pathname, e && e.stack ? e.stack : e);
    if (!res.headersSent) send(res, 500, JSON.stringify({ error: "Server error: " + (e && e.message ? e.message : e) }), "application/json");
    else try { res.end(); } catch (e2) {}
  }
}

/* ---------- server ---------- */
const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  const u = new URL(req.url || "/", "http://localhost");
  let pathname = u.pathname;

  // host-header checks: refuse obvious cross-site requests to the API
  // vercel.json rewrites apply to every path (e.g. /api/models -> /api/account?action=models)
  {
    const target = rewrite(pathname, u.search);
    pathname = target.pathname;
    if (target.search !== u.search) u.search = target.search;
  }
  res.on("finish", () => {
    const ms = Date.now() - t0;
    if (!/\.(css|js|woff2|png|svg)$/.test(pathname)) console.log(req.method, u.pathname + u.search, "->", res.statusCode, ms + "ms");
  });
  if (pathname.startsWith("/api/")) return handleApi(req, res, pathname, u.search);
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
  return serveStatic(req, res, pathname);
});

server.listen(PORT, HOST, () => {
  const addrs = [];
  const ifaces = os.networkInterfaces();
  for (const k of Object.keys(ifaces)) for (const a of ifaces[k] || []) if (a.family === "IPv4" && !a.internal) addrs.push(a.address);
  console.log("Claudia is running:");
  console.log("  http://localhost:" + PORT + "/");
  if (addrs.length) console.log("  http://" + addrs[0] + ":" + PORT + "/  (same Wi-Fi)");
  console.log("  login: http://localhost:" + PORT + "/login");
});
