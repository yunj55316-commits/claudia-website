// Rebuilds plugins/3d-catalog.json from the npm registry.
//   npm i --no-save three@0.160.0 semver && node scripts/build-3d-catalog.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "package.json"));
const semver = require("semver");
const THREE_VERSION = "0.160.0";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const jsm = path.join(path.dirname(require.resolve("three")), "..", "examples", "jsm");

const GROUPS = ["controls", "loaders", "exporters", "postprocessing", "geometries", "objects", "environments", "lights",
  "lines", "modifiers", "curves", "helpers", "interactive", "animation", "cameras", "csm", "effects", "materials",
  "math", "misc", "physics", "renderers", "shaders", "textures", "utils", "webxr"];
const addons = {};
for (const group of GROUPS) {
  const dir = path.join(jsm, group);
  if (!fs.existsSync(dir)) continue;
  addons[group] = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => f.slice(0, -3)).sort();
}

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
];

const view = (spec, field) => {
  const out = execFileSync("npm", ["view", spec, field, "--json"], { encoding: "utf8" }).trim();
  return out ? JSON.parse(out) : undefined;
};

const libs = [];
for (const [name, use] of LIBS) {
  const latest = view(name, "version");
  const versions = [view(name, "versions")].flat().filter((v) => !semver.prerelease(v) && semver.lte(v, latest)).reverse();
  let picked = null;
  for (const v of versions.slice(0, 80)) {
    const peers = view(`${name}@${v}`, "peerDependencies") || {};
    if (!peers.three || semver.satisfies(THREE_VERSION, peers.three)) { picked = v; break; }
  }
  if (!picked) { console.warn("skip (needs newer three):", name); continue; }
  libs.push({ name, version: picked, use, license: view(`${name}@${picked}`, "license") || "see package",
    url: `https://esm.sh/${name}@${picked}?external=three` });
  console.log(name, picked);
}

const catalog = {
  threeVersion: THREE_VERSION,
  importmap: {
    imports: {
      three: `https://unpkg.com/three@${THREE_VERSION}/build/three.module.js`,
      "three/addons/": `https://unpkg.com/three@${THREE_VERSION}/examples/jsm/`,
      "three/examples/jsm/": `https://unpkg.com/three@${THREE_VERSION}/examples/jsm/`,
    },
  },
  addons,
  libs,
};
fs.writeFileSync(path.join(root, "plugins", "3d-catalog.json"), JSON.stringify(catalog, null, 1) + "\n");
console.log("addons:", Object.values(addons).flat().length, "libs:", libs.length);
