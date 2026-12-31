// Collects public Three.js / 3D packages from the npm registry search API.
//   node scripts/scrape-3d-plugins.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QUERIES = [
  "keywords:threejs", "keywords:three.js", "keywords:three-js", "keywords:three", "keywords:react-three-fiber",
  "three.js loader", "three.js controls", "three.js editor", "three.js gizmo", "three.js shader", "three.js material",
  "three.js postprocessing", "three.js particles", "three.js physics", "three.js animation", "three.js camera",
  "three.js terrain", "three.js water sky", "three.js text", "three.js geometry", "three.js csg", "three.js gltf",
  "three.js exporter", "three.js character", "three.js vr ar", "gaussian splatting", "webgl scene editor",
];
const MIN_MONTHLY = 200;
const RELEVANT = /three(\.|-| )?js|\bthree\b|react-three|\br3f\b|gltf|gaussian.?splat/i;
const JUNK = /eslint|babel|tsconfig|^@types\/|webpack|rollup-plugin|cli-template|^create-/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(text, from) {
  const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(text)}&size=250&from=${from}`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    const r = await fetch(url);
    if (r.ok) return r.json();
    await sleep(attempt * 3000); // the registry rate-limits bursts
  }
  console.warn("gave up:", text, from);
  return { objects: [] };
}

const found = new Map();
for (const q of QUERIES) {
  const pages = q.startsWith("keywords:") ? 6 : 1;
  for (let page = 0; page < pages; page++) {
    const { objects } = await search(q, page * 250);
    for (const { package: p, downloads } of objects) {
      const monthly = downloads?.monthly || 0;
      const about = [p.name, p.description, ...(p.keywords || [])].join(" ");
      if (monthly < MIN_MONTHLY || JUNK.test(p.name) || !RELEVANT.test(about)) continue;
      const description = String(p.description || "").replace(/[\r\n`<>]+/g, " ").trim().slice(0, 140);
      found.set(p.name, { name: p.name, version: p.version, monthly, description });
    }
    await sleep(700);
    if (objects.length < 250) break;
  }
  console.log(q, "->", found.size);
}

const packages = [...found.values()].sort((a, b) => b.monthly - a.monthly);
if (packages.length < 100) throw new Error("Too few results, keeping the old file.");
fs.writeFileSync(path.join(root, "plugins", "3d-community.json"),
  JSON.stringify({ generated: new Date().toISOString().slice(0, 10), count: packages.length, packages }, null, 0).replace(/\},\{/g, "},\n{") + "\n");
console.log("saved", packages.length, "packages");
