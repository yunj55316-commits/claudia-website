// Quick syntax + sanity checker for the site (no deps).
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const os = require("os");
const { spawnSync } = require("child_process");
let bad = 0;
function check(name, code) {
  try { new vm.Script(code, { filename: name }); console.log("ok   ", name); }
  catch (e) { bad++; console.log("FAIL ", name, "-", e.message); }
}
function checkModule(name, code) {
  const tmp = path.join(os.tmpdir(), "claudia-check-" + process.pid + "-" + Math.random().toString(36).slice(2) + ".mjs");
  fs.writeFileSync(tmp, code);
  const r = spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8" });
  fs.unlinkSync(tmp);
  if (r.status === 0) console.log("ok   ", name);
  else { bad++; console.log("FAIL ", name, "-", (r.stderr || "").split("\n").find((l) => /Error/.test(l)) || "syntax error"); }
}
for (const f of ["intro/cutscene.js", "js/cosmos/stage.js", "js/cosmos/galaxy.js", "js/cosmos/core.js", "js/cosmos/debris.js", "js/cosmos/effects.js", "js/cosmos/shaders.js", "sdk/claudia-3d.js", "cli/claudia-intro.mjs", "scripts/build-3d-catalog.mjs", "scripts/scrape-3d-plugins.mjs"]) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { console.log("miss ", f); continue; }
  checkModule(f, fs.readFileSync(p, "utf8"));
}
for (const f of ["js/alive.js", "js/next.js", "js/pro.js", "js/dialog.js", "js/preview.js", "js/topbar.js", "js/workspace.js", "js/scene3d.js", "js/studio.js", "js/agent.js", "sw.js", "intro/boot.js", "kit/claudia-kit.js", "server.cjs"]) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { console.log("miss ", f); continue; }
  check(f, fs.readFileSync(p, "utf8"));
}
for (const f of ["api/chat.js", "api/account.js", "api/auth.js", "api/content.js", "api/solana.js", "api/workspace.js", "api/_lib/agents.js", "api/_lib/boost.js", "api/_lib/claudia.js", "api/_lib/prompt.js"]) {
  check(f, fs.readFileSync(path.join(root, f), "utf8"));
}
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
let n = 0;
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) check("index.html inline #" + (++n), m[1]);
for (const page of ["login.html", "upgrade.html"]) {
  const h = fs.readFileSync(path.join(root, page), "utf8");
  let k = 0;
  for (const m of h.matchAll(/<script(?![^>]*\b(?:src|type)=)[^>]*>([\s\S]*?)<\/script>/g)) check(page + " inline #" + (++k), m[1]);
}
for (const f of ["plugins/web-plugins.json", "plugins/plugins.json", "plugins/3d-catalog.json", "plugins/3d-community.json", "api/_lib/skills-data.json", "vercel.json", "manifest.webmanifest"]) {
  try { JSON.parse(fs.readFileSync(path.join(root, f), "utf8")); console.log("ok   ", f); } catch (e) { bad++; console.log("FAIL ", f, "-", e.message); }
}
// static asset references in html/js/css
const files = ["index.html", "js/alive.js", "js/next.js", "js/pro.js", "js/studio.js", "js/scene3d.js", "js/topbar.js", "js/preview.js", "js/workspace.js"];
const missing = new Set();
for (const f of files) {
  const t = fs.readFileSync(path.join(root, f), "utf8");
  for (const m of t.matchAll(/(?:href|src)=["'](\/[A-Za-z0-9_.\/-]+)["']/g)) {
    const u = m[1];
    if (u.startsWith("/api/") || u.startsWith("/login") || u.startsWith("/upgrade") || u.startsWith("/sdk/") && u.endsWith(".js") === false && false) {}
    if (u.startsWith("/api/") || u === "/" || u.startsWith("/wsite/") || /^\/(login|signup|upgrade|pricing)$/.test(u)) continue;
    if (!fs.existsSync(path.join(root, u.replace(/^\//, "")))) missing.add(f + ": " + u);
  }
}
if (missing.size) { console.log("missing refs:\n " + [...missing].join("\n ")); }
console.log(bad ? "FAILURES: " + bad : "all parsed");
process.exit(bad ? 1 : 0);
