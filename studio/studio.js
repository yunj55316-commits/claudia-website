/* Claudia 3D Scene Studio — edit a scene in the browser.
   mountStudio(THREE, addons, container, { catalog, onSend, onReplay }) -> { dispose() } */

const CSS = `
.st{display:grid;grid-template-columns:minmax(0,1fr) 300px;grid-template-rows:auto minmax(0,1fr);height:100%;background:#120e17;color:#f4e9e2;font:13px ui-sans-serif,system-ui,sans-serif}
.st *{box-sizing:border-box}
.st-top{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:10px 12px;border-bottom:1px solid #ffffff18}
.st-top strong{font:500 18px ui-serif,Georgia,serif;margin-right:10px}
.st button,.st select,.st input,.st .st-file{font:inherit;color:inherit;background:#ffffff10;border:1px solid #ffffff1f;border-radius:8px;padding:6px 10px}
.st button,.st .st-file{cursor:pointer}
.st button:hover,.st .st-file:hover{background:#ffffff22}
.st button:focus-visible,.st input:focus-visible{outline:2px solid #ff9d76}
.st button[aria-pressed=true],.st button.st-main{background:#c96442;border-color:#c96442;color:#fff}
.st option{background:#201a28}
.st-gap{flex:1}
.st-view{position:relative;min-height:0;overflow:hidden}
.st-view canvas{position:absolute;inset:0;width:100%!important;height:100%!important;touch-action:none}
.st-hint{position:absolute;left:12px;bottom:10px;opacity:.65;pointer-events:none;font-size:12px}
.st-side{border-left:1px solid #ffffff18;overflow:auto;padding:12px;min-height:0}
.st-side h3{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#ff9d76;margin:16px 0 8px}
.st-side h3:first-child{margin-top:0}
.st-obj{display:block;width:100%;text-align:left;margin-bottom:4px}
.st-row{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.st-row input[type=color]{width:52px;height:30px;padding:2px}
.st-row input[type=range]{width:150px;padding:0}
.st-side input[type=search]{width:100%;margin-bottom:8px}
.st-lib{border:1px solid #ffffff18;border-radius:8px;padding:8px;margin-bottom:6px}
.st-lib b{display:block}.st-lib span{opacity:.7;font-size:12px}
.st-lib button{float:right;padding:2px 8px;font-size:12px}
.st-toast{position:absolute;top:10px;left:50%;transform:translateX(-50%);background:#000c;border-radius:99px;padding:6px 14px}
@media(max-width:760px){.st{grid-template-columns:1fr;grid-template-rows:auto 55% minmax(0,1fr)}.st-side{border-left:0;border-top:1px solid #ffffff18}}
`;

const SHAPES = {
  Box: (T) => new T.BoxGeometry(1.2, 1.2, 1.2),
  Sphere: (T) => new T.SphereGeometry(0.75, 48, 32),
  Torus: (T) => new T.TorusGeometry(0.7, 0.24, 24, 72),
  Knot: (T) => new T.TorusKnotGeometry(0.6, 0.2, 160, 24),
  Cone: (T) => new T.ConeGeometry(0.7, 1.4, 48),
  Cylinder: (T) => new T.CylinderGeometry(0.6, 0.6, 1.3, 48),
  Crystal: (T) => new T.IcosahedronGeometry(0.85, 0),
  Capsule: (T) => new T.CapsuleGeometry(0.45, 0.8, 8, 24),
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function sceneHtml(json, settings, catalog) {
  const data = JSON.stringify(json).replace(/</g, "\\u003c");
  const imports = JSON.stringify(catalog.importmap);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My 3D scene</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:${settings.background}}canvas{display:block}</style>
<script type="importmap">${imports}</script>
</head>
<body>
<script type="module">
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("${settings.background}");
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
scene.add(new THREE.ObjectLoader().parse(${data}));
const sun = new THREE.DirectionalLight(0xffe0c8, 1.6);
sun.position.set(4, 8, 5);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
camera.position.set(5, 3.5, 7);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 0);
controls.enableDamping = true;
controls.autoRotate = ${settings.spin} && !matchMedia("(prefers-reduced-motion: reduce)").matches;
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
</script>
</body>
</html>
`;
}

export function mountStudio(THREE, addons, container, options = {}) {
  const catalog = options.catalog;
  const root = document.createElement("div");
  root.className = "st";
  root.innerHTML = `<style>${CSS}</style>
  <div class="st-top"><strong>3D Scene Studio</strong>
    <select data-el="shape" aria-label="Shape">${Object.keys(SHAPES).map((s) => `<option>${s}</option>`).join("")}</select>
    <button data-act="add" class="st-main">+ Add</button>
    <button data-mode="translate" aria-pressed="true" title="W">Move</button>
    <button data-mode="rotate" aria-pressed="false" title="E">Rotate</button>
    <button data-mode="scale" aria-pressed="false" title="R">Scale</button>
    <button data-act="copy">Duplicate</button><button data-act="del">Delete</button>
    <span class="st-gap"></span>
    <label class="st-file">Import .glb<input data-el="import" type="file" accept=".glb" hidden></label>
    <button data-act="glb">Export .glb</button>
    <button data-act="html">Download HTML</button>
    ${options.onSend ? '<button data-act="send" class="st-main">Send to workspace</button>' : ""}
    ${options.onReplay ? '<button data-act="replay">▶ Replay intro</button>' : ""}
  </div>
  <div class="st-view"><div class="st-hint">Drag to orbit · scroll to zoom · click to select · W E R · Del</div></div>
  <aside class="st-side">
    <h3>Scene objects</h3><div data-el="list"></div>
    <h3>Selected</h3><div data-el="props"></div>
    <h3>Look</h3>
    <label class="st-row">Background <input data-el="bg" type="color" value="#17111f"></label>
    <label class="st-row">Glow <input data-el="bloom" type="range" min="0" max="1.5" step="0.05" value="0.35"></label>
    <label class="st-row">Auto-spin in export <input data-el="spin" type="checkbox" checked></label>
    <h3>Plugin library</h3>
    <input data-el="search" type="search" placeholder="Search plugins & addons" aria-label="Search plugins">
    <div data-el="libs"></div>
  </aside>`;
  container.appendChild(root);
  const el = (n) => root.querySelector(`[data-el="${n}"]`);
  const view = root.querySelector(".st-view");
  const abort = new AbortController();
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: abort.signal });

  const toast = (text) => {
    const t = document.createElement("div");
    t.className = "st-toast"; t.textContent = text; view.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) {
    view.innerHTML = '<p style="padding:24px">WebGL is not available in this browser.</p>';
    return { dispose: () => root.remove() };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  view.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#17111f");
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new addons.RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  const sun = new THREE.DirectionalLight(0xffe0c8, 1.6);
  sun.position.set(4, 8, 5);
  scene.add(sun, new THREE.GridHelper(20, 20, 0x6a4560, 0x33263c));
  const world = new THREE.Group(); // everything the user owns (this is what gets exported)
  scene.add(world);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  camera.position.set(5, 3.8, 7.5);
  const orbit = new addons.OrbitControls(camera, renderer.domElement);
  orbit.target.set(0, 1, 0);
  orbit.enableDamping = true;
  const gizmo = new addons.TransformControls(camera, renderer.domElement);
  scene.add(gizmo);
  on({ addEventListener: (t, f) => gizmo.addEventListener(t, f) }, "dragging-changed", (e) => { orbit.enabled = !e.value; });

  const composer = new addons.EffectComposer(renderer);
  composer.addPass(new addons.RenderPass(scene, camera));
  const bloom = new addons.UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.4, 0.85);
  composer.addPass(bloom);
  composer.addPass(new addons.OutputPass());

  let selected = null, count = 0;

  function drawList() {
    el("list").innerHTML = world.children.map((o, i) =>
      `<button class="st-obj" data-pick="${i}" aria-pressed="${o === selected}">${esc(o.name)}</button>`).join("") || "<p>Empty. Press + Add.</p>";
  }
  function drawProps() {
    const m = selected && selected.isMesh ? selected.material : null;
    el("props").innerHTML = !selected ? "<p>Nothing selected.</p>" : !m ? "<p>Imported model: move, rotate or scale it.</p>" : `
      <label class="st-row">Color <input type="color" data-prop="color" value="#${m.color.getHexString()}"></label>
      <label class="st-row">Metal <input type="range" data-prop="metalness" min="0" max="1" step="0.01" value="${m.metalness}"></label>
      <label class="st-row">Rough <input type="range" data-prop="roughness" min="0" max="1" step="0.01" value="${m.roughness}"></label>
      <label class="st-row">Emit <input type="range" data-prop="emissiveIntensity" min="0" max="2" step="0.05" value="${m.emissiveIntensity}"></label>
      <label class="st-row">Wireframe <input type="checkbox" data-prop="wireframe" ${m.wireframe ? "checked" : ""}></label>`;
  }
  function select(obj) {
    selected = obj || null;
    selected ? gizmo.attach(selected) : gizmo.detach();
    drawList(); drawProps();
  }
  function add(shape, color, pos, emit = 0.15) {
    const mesh = new THREE.Mesh(SHAPES[shape](THREE), new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: emit, metalness: 0.35, roughness: 0.3 }));
    mesh.name = `${shape} ${++count}`;
    mesh.position.fromArray(pos || [((count * 1.7) % 5) - 2.5, 1, ((count * 1.1) % 3) - 1.5]);
    world.add(mesh);
    select(mesh);
  }
  function remove() {
    if (!selected) return;
    world.remove(selected);
    select(null);
  }
  function duplicate() {
    if (!selected) return;
    const copy = selected.clone(true);
    copy.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); });
    copy.position.x += 1.4;
    copy.name = `${selected.name.replace(/ \d+$/, "")} ${++count}`;
    world.add(copy);
    select(copy);
  }
  function setMode(mode) {
    gizmo.setMode(mode);
    root.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  }
  function download(name, data, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const exportHtml = () => sceneHtml(world.toJSON(), { background: el("bg").value, spin: el("spin").checked }, catalog);

  function drawLibs() {
    const q = el("search").value.trim().toLowerCase();
    const libs = catalog.libs.filter((l) => !q || (l.name + " " + l.use).toLowerCase().includes(q));
    const files = Object.entries(catalog.addons).flatMap(([g, list]) => list.map((n) => `${g}/${n}`));
    const hits = q ? files.filter((f) => f.toLowerCase().includes(q)).slice(0, 30) : [];
    const card = (title, sub, copy) => `<div class="st-lib"><button data-copy="${esc(copy)}">Copy</button><b>${esc(title)}</b><span>${esc(sub)}</span></div>`;
    el("libs").innerHTML =
      `<p style="opacity:.65">${files.length} official Three.js addons and ${libs.length} libraries. Search, then copy the import.</p>` +
      libs.map((l) => card(`${l.name} ${l.version}`, l.use, `import * as lib from "${l.url}";`)).join("") +
      hits.map((f) => card(f.split("/")[1], "addon · " + f.split("/")[0], `import * as addon from "three/addons/${f}.js";`)).join("");
  }

  on(root, "click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.mode) setMode(b.dataset.mode);
    if (b.dataset.pick) select(world.children[+b.dataset.pick]);
    if (b.dataset.copy) navigator.clipboard.writeText(b.dataset.copy).then(() => toast("Import copied"), () => toast("Copy blocked by browser"));
    const act = b.dataset.act;
    if (act === "add") add(el("shape").value, "#ff8a65");
    if (act === "copy") duplicate();
    if (act === "del") remove();
    if (act === "html") download("scene.html", exportHtml(), "text/html");
    if (act === "send") options.onSend(exportHtml());
    if (act === "replay") options.onReplay();
    if (act === "glb") new addons.GLTFExporter().parse(world, (buf) => download("scene.glb", buf, "model/gltf-binary"),
      () => toast("Export failed"), { binary: true });
  });
  on(el("props"), "input", (e) => {
    const key = e.target.dataset.prop;
    if (!key || !selected) return;
    const m = selected.material;
    if (key === "color") { m.color.set(e.target.value); m.emissive.set(e.target.value); }
    else if (key === "wireframe") m.wireframe = e.target.checked;
    else m[key] = +e.target.value;
  });
  on(el("bg"), "input", (e) => scene.background.set(e.target.value));
  on(el("bloom"), "input", (e) => { bloom.strength = +e.target.value; });
  on(el("search"), "input", drawLibs);
  on(el("import"), "change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const gltf = await new addons.GLTFLoader().parseAsync(await file.arrayBuffer(), "");
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()).length() || 1;
      const holder = new THREE.Group();
      holder.name = file.name;
      model.position.sub(box.getCenter(new THREE.Vector3()));
      holder.add(model);
      holder.scale.setScalar(3 / size);
      holder.position.y = 1.2;
      world.add(holder);
      select(holder);
    } catch (err) {
      toast("Could not read that .glb (compressed models need extra decoders)");
    }
  });

  let down = null;
  const ray = new THREE.Raycaster();
  on(renderer.domElement, "pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  on(renderer.domElement, "pointerup", (e) => {
    if (!down || gizmo.dragging || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(world.children, true)[0];
    let obj = hit && hit.object;
    while (obj && obj.parent !== world) obj = obj.parent;
    select(obj);
  });
  on(window, "keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || document.querySelector(".cc-root")) return;
    const k = e.key.toLowerCase();
    if (k === "w") setMode("translate");
    if (k === "e") setMode("rotate");
    if (k === "r" && !e.metaKey && !e.ctrlKey) setMode("scale");
    if (k === "delete" || k === "backspace") remove();
  });

  const resize = () => {
    const w = view.clientWidth || 1, h = view.clientHeight || 1;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(view);

  add("Knot", "#ff8a65", [0, 1.4, 0], 0.3);
  add("Sphere", "#f48fb1", [-2.3, 0.8, 0.3]);
  add("Crystal", "#8fb3ff", [2.3, 0.9, -0.2]);
  select(world.children[0]);
  drawLibs();
  resize();
  renderer.setAnimationLoop(() => { orbit.update(); composer.render(); });

  return {
    exportHtml,
    dispose() {
      abort.abort();
      ro.disconnect();
      renderer.setAnimationLoop(null);
      gizmo.dispose(); orbit.dispose(); env.dispose(); pmrem.dispose(); renderer.dispose();
      root.remove();
    },
  };
}
