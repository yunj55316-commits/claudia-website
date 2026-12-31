// Rebuilds plugins/3d-catalog.json from the npm registry: every official Three.js
// addon in examples/jsm (all groups, top level and nested) plus the best community libs.
//   node scripts/build-3d-catalog.mjs
// No npm install needed: it talks to the registry over HTTPS.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// fileURLToPath keeps this working on Windows (/C:/... would become a broken path)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const THREE_VERSION = process.env.THREE_VERSION || "0.188.0";
const CDN = "https://unpkg.com/three@" + THREE_VERSION + "/examples/jsm/";

const get = async (url) => {
  for (let i = 1; i <= 4; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Claudia-Catalog" } });
      if (r.ok) return r;
    } catch (e) {}
    await new Promise((res) => setTimeout(res, i * 800));
  }
  throw new Error("fetch failed: " + url);
};

/* ---------- 1. every official addon ---------- */
const meta = await (await get(CDN + "?meta")).json();
const paths = meta.files.map((f) => f.path);
const addons = {};
const nested = {};
for (const p of paths) {
  const rel = p.replace("/examples/jsm/", "");
  const parts = rel.split("/");
  if (parts.length === 2 && parts[1].endsWith(".js")) {
    (addons[parts[0]] ||= []).push(parts[1].slice(0, -3));
  } else if (parts.length > 1) {
    const group = parts[0];
    (nested[group] ||= []).push(rel); // e.g. tsl/display/BloomNode.js
  }
}
for (const g of Object.keys(addons)) addons[g].sort();
const rootFiles = paths.filter((p) => p.replace("/examples/jsm/", "").indexOf("/") < 0).map((p) => path.basename(p));
const nestedSorted = {};
for (const g of Object.keys(nested).sort()) nestedSorted[g] = nested[g].sort();

/* ---------- 2. community libraries that work with this three ---------- */
const LIBS = [
  ["gsap", "Timelines and cutscene animation"],
  ["@theatre/core", "Keyframed cinematic sequences"],
  ["@theatre/studio", "Visual keyframe editor (AGPL, dev use)"],
  ["camera-controls", "Smooth camera moves for shots"],
  ["cannon-es", "Lightweight physics"],
  ["@dimforge/rapier3d-compat", "Fast WASM physics"],
  ["postprocessing", "Merged post effects"],
  ["n8ao", "Ambient occlusion"],
  ["lil-gui", "Tweak panel"],
  ["tweakpane", "Parameter editor"],
  ["troika-three-text", "Crisp SDF 3D text"],
  ["three-mesh-bvh", "Fast raycasting and collision"],
  ["three-bvh-csg", "Boolean mesh editing"],
  ["three-custom-shader-material", "Extend built-in materials"],
  ["three.quarks", "Particle effects"],
  ["meshline", "Thick lines and trails"],
  ["@pixiv/three-vrm", "VRM characters"],
  ["yuka", "Game AI and steering"],
  ["three-pathfinding", "Navmesh pathfinding"],
  ["@mkkellogg/gaussian-splats-3d", "Gaussian splat viewer"],
  ["3d-tiles-renderer", "3D Tiles streaming"],
  ["@tweenjs/tween.js", "Tweening"],
  ["simplex-noise", "Procedural noise"],
  ["howler", "Sound"],
  ["lenis", "Smooth scroll for scroll-driven 3D"],
  ["stats-gl", "Performance monitor"],
  ["three-stdlib", "Community stand-alone addons"],
  ["@react-three/fiber", "React renderer for Three.js"],
  ["@react-three/drei", "React helpers for R3F"],
  ["three", "Core library (always included)"],
];

const REG = "https://registry.npmjs.org/";
async function packument(name) {
  const r = await get(REG + name.replace("/", "%2F"));
  return r.json();
}
function satisfies(ver, range) {
  // tiny semver check for "^0.188.0", ">=0.160.0", ">=", "*" — enough for peer deps
  if (!range || range === "*" || range === "latest") return true;
  const want = String(range).replace(/^[\^~>=< ]+/, "").split(" ")[0];
  const w = want.split(".").map(Number), v = ver.split("-")[0].split(".").map(Number);
  if (String(range).startsWith("^")) {
    // caret on 0.x: same major.minor
    if (w[0] === 0) return v[0] === w[0] && v[1] === w[1] && v[2] >= w[2];
    return v[0] === w[0];
  }
  if (String(range).startsWith("~")) return v[0] === w[0] && v[1] === w[1];
  for (let i = 0; i < 3; i++) if (v[i] !== w[i]) return v[i] > w[i];
  return true;
}

const libs = [];
for (const [name, use] of LIBS) {
  try {
    const p = await packument(name);
    const latest = p["dist-tags"].latest;
    const vers = Object.keys(p.versions).filter((v) => !/-/.test(v));
    let picked = null, license = "see package";
    for (const v of vers.slice(-80).reverse()) {
      const peers = p.versions[v].peerDependencies || {};
      if (!peers.three || satisfies(THREE_VERSION, peers.three)) { picked = v; license = p.versions[v].license || license; break; }
    }
    if (!picked) { console.warn("skip (needs another three):", name); continue; }
    libs.push({ name, version: picked, use, license, url: "https://esm.sh/" + name + "@" + picked + "?external=three" });
    console.log("lib", name, picked);
  } catch (e) { console.warn("lib failed:", name, e.message); }
}

const count = Object.values(addons).reduce((n, a) => n + a.length, 0) +
  Object.values(nestedSorted).reduce((n, a) => n + a.length, 0);
if (count < 300) throw new Error("Too few addons (" + count + "), keeping the old catalog.");

const catalog = {
  threeVersion: THREE_VERSION,
  generated: new Date().toISOString().slice(0, 10),
  importmap: {
    imports: {
      three: "https://unpkg.com/three@" + THREE_VERSION + "/build/three.module.js",
      "three/addons/": CDN,
      "three/examples/jsm/": CDN,
    },
  },
  addons,
  nested: nestedSorted,
  rootFiles,
  libs,
};
fs.writeFileSync(path.join(root, "plugins", "3d-catalog.json"), JSON.stringify(catalog, null, 1) + "\n");
console.log("three", THREE_VERSION, "| addon groups:", Object.keys(addons).length, "| addons:", count, "| libs:", libs.length);
