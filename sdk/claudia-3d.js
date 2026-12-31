/*
 * Claudia 3D SDK v1.1.0
 * A helper layer over Three.js for cinematic 3D websites, product viewers and games.
 *
 * Usage:
 *   import { createScene } from "./claudia-3d.js";
 *   const scene = await createScene({ container: "#scene" });
 *   scene.icosa({ radius: 1.2, color: "#ff7a45" });
 *   scene.particles({ count: 2200, shape: "spiral" });
 *   scene.orbit(planet, { radius: 3.2, speed: 0.4 });
 *   scene.floor({ y: -1.8, grid: true });
 *   scene.text({ text: "CLAUDIA", position: [0, 2.2, 0] });
 *   scene.pick((hits) => console.log(hits[0].object));
 *
 * New in 1.1: floor, grid, text, tube, cylinder, cone, light, orbit, pick,
 * spiral particles.
 * Three.js is loaded from a CDN on first use (unpkg, then jsdelivr).
 */

const THREE_URLS = [
  "https://unpkg.com/three@0.188.0/build/three.module.js",
  "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js",
];

let threePromise = null;
async function loadThree() {
  if (window.THREE && window.THREE.Scene) return window.THREE;
  if (!threePromise) {
    threePromise = (async () => {
      let lastErr = null;
      for (const url of THREE_URLS) {
        try {
          const mod = await import(url);
          return mod;
        } catch (err) {
          lastErr = err;
        }
      }
      throw new Error("Could not load Three.js from CDN: " + (lastErr && lastErr.message ? lastErr.message : lastErr));
    })();
  }
  return threePromise;
}

function toVec(THREE, v, fallback) {
  if (v && typeof v === "object" && !Array.isArray(v)) v = [v.x || 0, v.y || 0, v.z || 0];
  if (!Array.isArray(v)) v = fallback;
  return new THREE.Vector3(Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0);
}

function applyTransform(obj, o) {
  if (Array.isArray(o.position)) obj.position.set(o.position[0] || 0, o.position[1] || 0, o.position[2] || 0);
  if (Array.isArray(o.rotation)) obj.rotation.set(o.rotation[0] || 0, o.rotation[1] || 0, o.rotation[2] || 0);
  if (Array.isArray(o.scale)) obj.scale.set(o.scale[0] || 1, o.scale[1] || 1, o.scale[2] || 1);
  if (typeof o.scale === "number") obj.scale.setScalar(o.scale);
}

function radialTexture(doc, inner, outer) {
  const c = doc.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function gradientTexture(doc, THREE, top, bottom) {
  const c = doc.createElement("canvas");
  c.width = 2;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createScene(options = {}) {
  const THREE = await loadThree();
  const doc = document;
  const o = options || {};
  const container = typeof o.container === "string"
    ? doc.querySelector(o.container)
    : (o.container || doc.querySelector("#scene"));
  if (!container) {
    throw new Error("Claudia3D: container not found. Add <div id=\"scene\"></div> or pass container.");
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: o.antialias !== false,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch (err) {
    throw new Error("Claudia3D: WebGL is not available in this browser.");
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.maxPixelRatio || 2));
  if ("outputColorSpace" in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (THREE.ACESFilmicToneMapping) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = Number(o.exposure) || 1.05;
  }
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.touchAction = "none";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const setBackground = (bg) => {
    if (Array.isArray(bg)) {
      scene.background = gradientTexture(doc, THREE, bg[0] || "#070b1a", bg[1] || "#02030a");
    } else if (typeof bg === "string") {
      scene.background = new THREE.Color(bg);
    }
  };
  setBackground(o.background === undefined ? ["#070b1a", "#02030a"] : o.background);
  if (o.fog && typeof o.fog === "object") {
    scene.fog = new THREE.Fog(o.fog.color || "#05060d", o.fog.near || 8, o.fog.far || 26);
  }

  const camOpts = o.camera || {};
  const target = toVec(THREE, camOpts.target, [0, 0, 0]);
  const camera = new THREE.PerspectiveCamera(
    Number(camOpts.fov) || 45,
    1,
    Number(camOpts.near) || 0.1,
    Number(camOpts.far) || 200
  );
  const startPos = toVec(THREE, camOpts.position, [0, 1.4, 8.5]);
  const startOffset = startPos.clone().sub(target);
  const sph = new THREE.Spherical().setFromVector3(startOffset);

  const prefersReduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const orb = Object.assign({
    autoRotate: !prefersReduced,
    speed: 0.22,
    zoom: true,
    rotate: true,
    minDistance: 3,
    maxDistance: 26,
    minPolar: 0.3,
    maxPolar: Math.PI - 0.3,
  }, o.orbit || {});
  if (o.autoRotate === false) orb.autoRotate = false;

  const state = {
    theta: sph.theta,
    phi: Math.min(orb.maxPolar, Math.max(orb.minPolar, sph.phi)),
    radius: Math.min(orb.maxDistance, Math.max(orb.minDistance, sph.radius)),
    dragging: false,
    pointers: new Map(),
    lastPinch: 0,
    lastX: 0,
    lastY: 0,
  };

  function updateCamera() {
    const sp = new THREE.Spherical(state.radius, state.phi, state.theta);
    const pos = new THREE.Vector3().setFromSpherical(sp).add(target);
    camera.position.copy(pos);
    camera.lookAt(target);
  }
  updateCamera();

  // Lights
  if (o.lights !== false) {
    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a0d2e, 0.9));
    const key = new THREE.PointLight(0xffc89a, 60, 0, 2);
    key.position.set(5, 6, 6);
    scene.add(key);
    const rim = new THREE.PointLight(0x6f8bff, 70, 0, 2);
    rim.position.set(-7, -3, -4);
    scene.add(rim);
  }

  // Pointer orbit + zoom
  const dom = renderer.domElement;
  function onPointerDown(e) {
    if (!orb.rotate && !orb.zoom) return;
    dom.setPointerCapture && dom.setPointerCapture(e.pointerId);
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    if (state.pointers.size === 2) {
      const p = [...state.pointers.values()];
      state.lastPinch = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }
  }
  function onPointerMove(e) {
    if (!state.pointers.has(e.pointerId)) return;
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (state.pointers.size === 2) {
      if (!orb.zoom) return;
      const p = [...state.pointers.values()];
      const dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (state.lastPinch > 0) {
        state.radius = Math.min(orb.maxDistance, Math.max(orb.minDistance, state.radius * (state.lastPinch / dist)));
      }
      state.lastPinch = dist;
      return;
    }
    if (!orb.rotate) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.theta -= dx * 0.006;
    state.phi = Math.min(orb.maxPolar, Math.max(orb.minPolar, state.phi - dy * 0.006));
  }
  function onPointerUp(e) {
    state.pointers.delete(e.pointerId);
    state.dragging = state.pointers.size > 0;
    if (state.pointers.size < 2) state.lastPinch = 0;
    if (state.pointers.size === 1) {
      const p = [...state.pointers.values()][0];
      state.lastX = p.x;
      state.lastY = p.y;
    }
  }
  function onWheel(e) {
    if (!orb.zoom) return;
    e.preventDefault();
    const k = Math.exp((e.deltaY || 0) * 0.0012);
    state.radius = Math.min(orb.maxDistance, Math.max(orb.minDistance, state.radius * k));
  }
  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointercancel", onPointerUp);
  dom.addEventListener("wheel", onWheel, { passive: false });

  // Click picking (raycast)
  const pickCbs = [];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downPos = null;
  function onPickDown(e) {
    downPos = { x: e.clientX, y: e.clientY };
  }
  function onPickUp(e) {
    if (!downPos) return;
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (moved > 7 || !pickCbs.length) return;
    const rect = dom.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(scene.children, true).filter((h) => h.object && (h.object.isMesh || h.object.isSprite));
    for (const cb of pickCbs) {
      try { cb(hits, e); } catch (err) { /* keep rendering */ }
    }
  }
  dom.addEventListener("pointerdown", onPickDown);
  dom.addEventListener("pointerup", onPickUp);

  // Helpers
  const animators = [];
  const frameCbs = [];
  const owned = [];
  const baseY = new Map();
  let disposed = false;
  let elapsed = 0;
  let lastT = 0;

  function material(opt) {
    const col = opt.color === undefined ? "#ffffff" : opt.color;
    const emissive = opt.emissive === undefined ? col : opt.emissive;
    const opacity = opt.opacity === undefined ? 1 : Number(opt.opacity);
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(col),
      metalness: opt.metalness === undefined ? 0.4 : Number(opt.metalness),
      roughness: opt.roughness === undefined ? 0.28 : Number(opt.roughness),
      emissive: new THREE.Color(emissive),
      emissiveIntensity: opt.emissiveIntensity === undefined ? 0.55 : Number(opt.emissiveIntensity),
      flatShading: !!opt.flatShading,
      wireframe: !!opt.wireframe,
      transparent: opacity < 1,
      opacity: opacity,
    });
  }

  function addMesh(geo, opt) {
    const mesh = new THREE.Mesh(geo, material(opt));
    applyTransform(mesh, opt);
    scene.add(mesh);
    owned.push(mesh);
    return mesh;
  }

  function spin(obj, cfg) {
    cfg = cfg || {};
    animators.push({ kind: "spin", obj, x: Number(cfg.x) || 0, y: cfg.y === undefined ? 0.18 : Number(cfg.y), z: Number(cfg.z) || 0 });
    return obj;
  }
  function float(obj, cfg) {
    cfg = cfg || {};
    baseY.set(obj, obj.position.y);
    animators.push({
      kind: "float", obj,
      amp: cfg.amp === undefined ? 0.16 : Number(cfg.amp),
      speed: cfg.speed === undefined ? 1.1 : Number(cfg.speed),
      phase: Math.random() * Math.PI * 2,
    });
    return obj;
  }
  function pulse(obj, cfg) {
    cfg = cfg || {};
    animators.push({
      kind: "pulse", obj,
      amount: cfg.amount === undefined ? 0.05 : Number(cfg.amount),
      speed: cfg.speed === undefined ? 1.6 : Number(cfg.speed),
      phase: Math.random() * Math.PI * 2,
      base: obj.scale.clone(),
    });
    return obj;
  }
  function orbit(obj, cfg) {
    cfg = cfg || {};
    animators.push({
      kind: "orbit", obj,
      center: toVec(THREE, cfg.center, [0, 0, 0]),
      radius: cfg.radius === undefined ? 3 : Number(cfg.radius),
      speed: cfg.speed === undefined ? 0.4 : Number(cfg.speed),
      phase: cfg.phase === undefined ? Math.random() * Math.PI * 2 : Number(cfg.phase),
      height: cfg.height === undefined ? 0 : Number(cfg.height),
      tilt: cfg.tilt === undefined ? 0 : Number(cfg.tilt),
      spinY: cfg.spinY === undefined ? 0 : Number(cfg.spinY),
    });
    return obj;
  }

  const api = {
    three: THREE,
    scene,
    camera,
    renderer,
    canvas: dom,
    container,
    target,

    add(obj) {
      scene.add(obj);
      return obj;
    },
    remove(obj) {
      scene.remove(obj);
      return api;
    },

    sphere(opt = {}) {
      return addMesh(new THREE.SphereGeometry(Number(opt.radius) || 1, Number(opt.widthSegments) || 64, Number(opt.heightSegments) || 48), opt);
    },
    icosa(opt = {}) {
      const o2 = Object.assign({ flatShading: true, roughness: 0.22, metalness: 0.55, emissiveIntensity: 0.4 }, opt);
      return addMesh(new THREE.IcosahedronGeometry(Number(o2.radius) || 1, o2.detail === undefined ? 1 : Number(o2.detail)), o2);
    },
    torus(opt = {}) {
      const o2 = Object.assign({ metalness: 0.6, roughness: 0.22 }, opt);
      return addMesh(new THREE.TorusGeometry(Number(o2.radius) || 1, Number(o2.tube) || 0.28, 48, 128), o2);
    },
    knot(opt = {}) {
      const o2 = Object.assign({ metalness: 0.65, roughness: 0.2 }, opt);
      return addMesh(new THREE.TorusKnotGeometry(Number(o2.radius) || 1, Number(o2.tube) || 0.3, 180, 32), o2);
    },
    box(opt = {}) {
      const s = Array.isArray(opt.size) ? opt.size : [1, 1, 1];
      return addMesh(new THREE.BoxGeometry(Number(s[0]) || 1, Number(s[1]) || 1, Number(s[2]) || 1), opt);
    },
    ring(opt = {}) {
      const o2 = Object.assign({ side: THREE.DoubleSide }, opt);
      const mesh = addMesh(new THREE.RingGeometry(Number(o2.inner) || 0.8, Number(o2.outer) || 1.4, 96), o2);
      mesh.material.side = THREE.DoubleSide;
      if (o2.opacity === undefined) { mesh.material.transparent = true; mesh.material.opacity = 0.75; }
      return mesh;
    },
    cylinder(opt = {}) {
      const o2 = Object.assign({ metalness: 0.5, roughness: 0.3 }, opt);
      return addMesh(new THREE.CylinderGeometry(
        o2.radiusTop === undefined ? 1 : Number(o2.radiusTop),
        o2.radiusBottom === undefined ? 1 : Number(o2.radiusBottom),
        Number(o2.height) || 2,
        Number(o2.segments) || 48
      ), o2);
    },
    cone(opt = {}) {
      const o2 = Object.assign({ metalness: 0.5, roughness: 0.3 }, opt);
      return addMesh(new THREE.ConeGeometry(Number(o2.radius) || 1, Number(o2.height) || 2, Number(o2.segments) || 48), o2);
    },
    tube(opt = {}) {
      const pts = (Array.isArray(opt.points) ? opt.points : []).map((p) => toVec(THREE, p, [0, 0, 0]));
      if (pts.length < 2) pts.push(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0));
      const curve = new THREE.CatmullRomCurve3(pts, !!opt.closed, "catmullrom", opt.tension === undefined ? 0.5 : Number(opt.tension));
      const o2 = Object.assign({ metalness: 0.6, roughness: 0.25 }, opt);
      return addMesh(new THREE.TubeGeometry(curve, Number(o2.tubularSegments) || 160, Number(o2.tube) || 0.08, Number(o2.radialSegments) || 16, !!o2.closed), o2);
    },
    floor(opt = {}) {
      const o2 = Object.assign({ metalness: 0.7, roughness: 0.22 }, opt);
      const size = Number(o2.size) || 30;
      const mesh = addMesh(new THREE.PlaneGeometry(size, size, 1, 1), o2);
      mesh.rotation.x = -Math.PI / 2;
      if (Array.isArray(o2.position)) mesh.position.set(o2.position[0] || 0, o2.position[1] || 0, o2.position[2] || 0);
      else mesh.position.y = o2.y === undefined ? -1.8 : Number(o2.y);
      if (o2.grid !== false) {
        const div = Math.max(2, Math.min(200, Number(o2.divisions) || Math.round(size / 1.5)));
        const gh = api.grid({
          size, divisions: div,
          color: o2.gridColor === undefined ? "#3b4a86" : o2.gridColor,
          opacity: o2.gridOpacity === undefined ? 0.32 : Number(o2.gridOpacity),
          position: [mesh.position.x, mesh.position.y + 0.01, mesh.position.z],
        });
        mesh.userData.grid = gh;
      }
      return mesh;
    },
    grid(opt = {}) {
      const size = Number(opt.size) || 20;
      const div = Math.max(1, Math.min(200, Number(opt.divisions) || Math.round(size)));
      const gh = new THREE.GridHelper(size, div, new THREE.Color(opt.color || "#3b4a86"), new THREE.Color(opt.color || "#3b4a86"));
      if (gh.material) {
        gh.material.transparent = true;
        gh.material.opacity = opt.opacity === undefined ? 0.35 : Number(opt.opacity);
        gh.material.depthWrite = false;
      }
      if (Array.isArray(opt.position)) gh.position.set(opt.position[0] || 0, opt.position[1] || 0, opt.position[2] || 0);
      scene.add(gh);
      owned.push(gh);
      return gh;
    },
    text(opt = {}) {
      const str = String(opt.text === undefined ? "" : opt.text);
      const px = Math.max(24, Number(opt.pixelSize) || 96);
      const font = (opt.weight || "600") + " " + px + "px " + (opt.font || "Georgia, serif");
      const measure = doc.createElement("canvas").getContext("2d");
      measure.font = font;
      const cw = Math.max(2, Math.ceil(measure.measureText(str).width + px * 0.6));
      const ch = Math.max(2, Math.ceil(px * 1.5));
      const c = doc.createElement("canvas");
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext("2d");
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (opt.glow) {
        ctx.shadowColor = String(opt.glow);
        ctx.shadowBlur = px * 0.35;
      }
      ctx.fillStyle = opt.color === undefined ? "#ffffff" : opt.color;
      ctx.fillText(str, cw / 2, ch / 2);
      const tex = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: tex, transparent: true,
        opacity: opt.opacity === undefined ? 1 : Number(opt.opacity),
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      const hgt = Number(opt.size) || 0.5;
      sp.scale.set(hgt * (cw / ch), hgt, 1);
      if (Array.isArray(opt.position)) sp.position.set(opt.position[0] || 0, opt.position[1] || 0, opt.position[2] || 0);
      scene.add(sp);
      owned.push(sp);
      return sp;
    },
    light(opt = {}) {
      const type = String(opt.type || "point").toLowerCase();
      const col = new THREE.Color(opt.color || "#ffffff");
      let l;
      if (type === "ambient") {
        l = new THREE.AmbientLight(col, opt.intensity === undefined ? 0.8 : Number(opt.intensity));
      } else if (type === "hemi" || type === "hemisphere") {
        l = new THREE.HemisphereLight(new THREE.Color(opt.sky || opt.color || "#bfd4ff"), new THREE.Color(opt.ground || "#1a0d2e"), opt.intensity === undefined ? 0.9 : Number(opt.intensity));
      } else if (type === "dir" || type === "directional") {
        l = new THREE.DirectionalLight(col, opt.intensity === undefined ? 1.4 : Number(opt.intensity));
      } else if (type === "spot") {
        l = new THREE.SpotLight(col, opt.intensity === undefined ? 80 : Number(opt.intensity), 0, Number(opt.angle) || 0.6, opt.penumbra === undefined ? 0.4 : Number(opt.penumbra), 2);
        if (Array.isArray(opt.target)) {
          l.target.position.set(opt.target[0] || 0, opt.target[1] || 0, opt.target[2] || 0);
          scene.add(l.target);
        }
      } else {
        l = new THREE.PointLight(col, opt.intensity === undefined ? 45 : Number(opt.intensity), 0, 2);
      }
      if (Array.isArray(opt.position) && l.position) l.position.set(opt.position[0] || 0, opt.position[1] || 0, opt.position[2] || 0);
      if (opt.castShadow !== undefined && "castShadow" in l) l.castShadow = !!opt.castShadow;
      scene.add(l);
      owned.push(l);
      return l;
    },

    glow(opt = {}) {
      const color = opt.color === undefined ? "#ff8a50" : opt.color;
      const tex = new THREE.CanvasTexture(radialTexture(doc, "rgba(255,255,255,0.95)", "rgba(255,255,255,0.25)"));
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: new THREE.Color(color),
        transparent: true,
        opacity: opt.opacity === undefined ? 0.75 : Number(opt.opacity),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const size = Number(opt.size) || 5;
      sprite.scale.set(size, size, 1);
      if (Array.isArray(opt.position)) sprite.position.set(opt.position[0] || 0, opt.position[1] || 0, opt.position[2] || 0);
      scene.add(sprite);
      owned.push(sprite);
      return sprite;
    },

    particles(opt = {}) {
      const count = Math.max(1, Number(opt.count) || 1200);
      const radius = Number(opt.radius) || 14;
      const shape = opt.shape || "sphere";
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const b = Math.acos(2 * Math.random() - 1);
        let r;
        if (shape === "ring") {
          const rr = radius * (0.75 + Math.random() * 0.25);
          pos[i * 3] = Math.cos(a) * rr;
          pos[i * 3 + 1] = (Math.random() - 0.5) * (Number(opt.thickness) || 1.4);
          pos[i * 3 + 2] = Math.sin(a) * rr;
          continue;
        } else if (shape === "disc") {
          r = radius * Math.sqrt(Math.random());
          pos[i * 3] = Math.cos(a) * r;
          pos[i * 3 + 1] = (Math.random() - 0.5) * (Number(opt.thickness) || 0.8);
          pos[i * 3 + 2] = Math.sin(a) * r;
          continue;
        } else if (shape === "spiral") {
          const arms = Math.max(1, Number(opt.arms) || 3);
          const twist = opt.twist === undefined ? 0.55 : Number(opt.twist);
          const frac = Math.pow(Math.random(), 0.62);
          const rr = radius * frac;
          const arm = (Math.floor(Math.random() * arms) / arms) * Math.PI * 2;
          const ang = arm + rr * twist;
          const spread = ((1 - frac) * 0.5 + 0.12) * (Number(opt.scatter) || 1);
          pos[i * 3] = Math.cos(ang) * rr + (Math.random() - 0.5) * spread * 2;
          pos[i * 3 + 1] = (Math.random() - 0.5) * (Number(opt.thickness) || 0.5);
          pos[i * 3 + 2] = Math.sin(ang) * rr + (Math.random() - 0.5) * spread * 2;
          continue;
        } else {
          r = radius * Math.cbrt(Math.random());
        }
        pos[i * 3] = r * Math.sin(b) * Math.cos(a);
        pos[i * 3 + 1] = r * Math.cos(b);
        pos[i * 3 + 2] = r * Math.sin(b) * Math.sin(a);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: new THREE.Color(opt.color === undefined ? "#9db4ff" : opt.color),
        size: opt.size === undefined ? 0.045 : Number(opt.size),
        transparent: true,
        opacity: opt.opacity === undefined ? 0.8 : Number(opt.opacity),
        sizeAttenuation: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, mat);
      if (Array.isArray(opt.position)) pts.position.set(opt.position[0] || 0, opt.position[1] || 0, opt.position[2] || 0);
      scene.add(pts);
      owned.push(pts);
      const sp = opt.speed === undefined ? 0.03 : Number(opt.speed);
      if (sp) spin(pts, { y: sp, x: 0, z: 0 });
      return pts;
    },
    // alias
    stars(opt = {}) {
      return api.particles(Object.assign({ color: "#cfe0ff", size: 0.035, radius: 22, opacity: 0.7 }, opt));
    },

    rings(opt = {}) {
      const count = Math.max(1, Number(opt.count) || 3);
      const baseR = Number(opt.radius) || 2.2;
      const gap = Number(opt.gap) || 0.45;
      const color = opt.color === undefined ? "#ff7a45" : opt.color;
      const group = new THREE.Group();
      for (let i = 0; i < count; i++) {
        const geo = new THREE.TorusGeometry(baseR + i * gap, opt.tube === undefined ? 0.012 : Number(opt.tube), 16, 200);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(color),
          transparent: true,
          opacity: (opt.opacity === undefined ? 0.55 : Number(opt.opacity)) * (1 - i * 0.14),
        });
        const ring = new THREE.Mesh(geo, mat);
        ring.rotation.x = (opt.tilt === undefined ? 1.15 : Number(opt.tilt)) + i * 0.22;
        ring.rotation.y = i * 0.5;
        group.add(ring);
      }
      if (Array.isArray(opt.position)) group.position.set(opt.position[0] || 0, opt.position[1] || 0, opt.position[2] || 0);
      scene.add(group);
      owned.push(group);
      spin(group, { y: opt.speed === undefined ? 0.12 : Number(opt.speed), x: 0.02, z: 0 });
      return group;
    },

    float,
    spin,
    pulse,
    orbit,

    pick(fn) {
      if (typeof fn === "function") pickCbs.push(fn);
      return api;
    },

    onFrame(fn) {
      if (typeof fn === "function") frameCbs.push(fn);
      return api;
    },
    setBackground,

    get cameraPosition() { return camera.position; },

    resize() {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    pause() {
      renderer.setAnimationLoop(null);
      return api;
    },
    resume() {
      if (!disposed) {
        lastT = 0;
        renderer.setAnimationLoop(tick);
      }
      return api;
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      if (ro) ro.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("pointerdown", onPickDown);
      dom.removeEventListener("pointerup", onPickUp);
      window.removeEventListener("resize", api.resize);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
      if (scene.background && scene.background.isTexture) scene.background.dispose();
      renderer.dispose();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    },
  };

  function tick(now) {
    if (disposed) return;
    if (!lastT) lastT = now;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    elapsed += dt;
    if (orb.autoRotate && !state.dragging) state.theta += orb.speed * dt;
    updateCamera();
    for (const a of animators) {
      if (!a.obj) continue;
      if (a.kind === "spin") {
        a.obj.rotation.x += a.x * dt;
        a.obj.rotation.y += a.y * dt;
        a.obj.rotation.z += a.z * dt;
      } else if (a.kind === "float") {
        a.obj.position.y = (baseY.get(a.obj) || 0) + Math.sin(elapsed * a.speed + a.phase) * a.amp;
      } else if (a.kind === "pulse") {
        const s = 1 + Math.sin(elapsed * a.speed + a.phase) * a.amount;
        a.obj.scale.copy(a.base).multiplyScalar(s);
      } else if (a.kind === "orbit") {
        const t = elapsed * a.speed + a.phase;
        a.obj.position.set(
          a.center.x + Math.cos(t) * a.radius,
          a.center.y + a.height + Math.sin(t) * a.radius * a.tilt,
          a.center.z + Math.sin(t) * a.radius
        );
        if (a.spinY) a.obj.rotation.y += a.spinY * dt;
      }
    }
    for (const cb of frameCbs) {
      try { cb(dt, elapsed, api); } catch (err) { /* keep rendering */ }
    }
    renderer.render(scene, camera);
  }

  let ro = null;
  if (window.ResizeObserver) {
    ro = new ResizeObserver(() => api.resize());
    ro.observe(container);
  }
  window.addEventListener("resize", api.resize);
  api.resize();
  renderer.setAnimationLoop(tick);

  return api;
}

const Claudia3D = { create: createScene, createScene, version: "1.1.0" };
if (typeof window !== "undefined") window.Claudia3D = Claudia3D;
export default Claudia3D;
