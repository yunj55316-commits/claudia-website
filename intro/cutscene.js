/* Claudia × Claude — 3D opening cutscene.
   One file for the whole site: pass any Three.js (r160+) module in.
   playCutscene(THREE, { onDone, container }) -> { skip(), seek(seconds) } */

const END = 27;

/* start, camera from → to, target from → to, width that must stay in frame (for phones) */
const SHOTS = [
  { at: 0, p0: [-3.4, 4.6, 11.5], p1: [0, 2.7, 7.6], l0: [0, 2.3, -1], l1: [0, 2.05, -0.3], w: 5.6 },
  { at: 4.2, p0: [-1.3, 2.8, 1.55], p1: [-1.5, 2.78, 1.05], l0: [-2.12, 2.68, -1.1], l1: [-2.14, 2.7, -1.1], w: 2.1 },
  { at: 8.0, p0: [-0.15, 2.2, 3.7], p1: [-0.55, 2.12, 3.15], l0: [-0.82, 1.9, 0], l1: [-0.82, 1.94, 0], w: 1.5 },
  { at: 11.6, p0: [0.15, 2.2, 3.7], p1: [0.55, 2.12, 3.15], l0: [0.82, 1.9, 0], l1: [0.82, 1.94, 0], w: 1.5 },
  { at: 15.2, p0: [-2.4, 3.0, 6.2], p1: [1.6, 2.8, 6.0], l0: [0, 2.2, -0.3], l1: [0, 2.3, -0.3], w: 4.6 },
  { at: 19.2, p0: [0.5, 2.3, 4.6], p1: [0, 2.3, 4.2], l0: [0, 2.05, 0], l1: [0, 2.05, 0], w: 3.0 },
  { at: 21.6, p0: [0, 2.2, 4.4], p1: [0, 2.8, 7.2], l0: [0, 2.05, 0], l1: [0, 2.45, -0.4], w: 3.2 },
];

const LINES = [
  [0.7, 4.0, "", "Somewhere, in a shared workspace…"],
  [4.6, 7.8, "claudia-cli", "Two partners, one terminal."],
  [8.3, 11.4, "Claudia", "Hey, partner. Ready to make something beautiful?"],
  [11.9, 15.0, "Claude", "Right beside you. Always."],
  [15.5, 18.9, "Claudia", "I'll shape the scene, you keep the code honest."],
  [19.4, 21.4, "Claude", "Deal."],
];

const TERMINAL = [
  [4.3, "$ claudia start --partner claude"],
  [5.4, "✓ workspace mounted"],
  [6.0, "✓ claudia   design · 3D · front-end"],
  [6.6, "✓ claude    logic · review · care"],
  [9.0, "$ claudia plan \"our first website\""],
  [12.3, "$ claude review --kind"],
  [15.4, "+ index.html"],
  [16.2, "+ styles.css"],
  [17.0, "+ scene.js"],
  [18.2, "✓ saved to workspace"],
  [20.2, "♥ built together"],
];
const FILES = [[5.4, "our-project/"], [15.4, "index.html"], [16.2, "styles.css"], [17.0, "scene.js"], [17.8, "app.js"]];

const CSS = `
.cc-root{position:fixed;inset:0;z-index:2147483000;background:#0d0914;overflow:hidden;transition:opacity .7s;font-family:ui-sans-serif,system-ui,sans-serif;color:#fdf3ea}
.cc-root canvas{display:block;width:100%;height:100%}
.cc-bar{position:absolute;left:0;right:0;height:7vh;background:#000;pointer-events:none}
.cc-sub{position:absolute;left:50%;bottom:10vh;transform:translateX(-50%);width:max-content;max-width:88vw;text-align:center;font-size:clamp(15px,2.3vw,21px);padding:9px 20px;border-radius:14px;background:#0d0914c4;transition:opacity .25s;pointer-events:none;opacity:0}
.cc-sub b{display:block;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#ffab87;margin-bottom:3px}
.cc-title{position:absolute;left:0;right:0;top:10vh;text-align:center;opacity:0;pointer-events:none;font-family:ui-serif,Georgia,serif}
.cc-title h1{margin:0;font-weight:500;font-size:clamp(34px,7vw,72px);letter-spacing:-.02em;text-shadow:0 0 34px #ff6f91aa,0 2px 8px #000}
.cc-title p{margin:4px 0 0;font-size:clamp(13px,2vw,18px);color:#ffe0d3;text-shadow:0 2px 8px #000}
.cc-skip{position:absolute;right:16px;top:calc(7vh + 12px);z-index:2;border:1px solid #ffffff50;background:#0008;color:#fff;border-radius:999px;padding:9px 18px;font:13px ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.cc-skip:hover,.cc-sound:hover{background:#fff3}
.cc-sound{position:absolute;left:16px;top:calc(7vh + 12px);z-index:2;border:1px solid #ffffff50;background:#0008;color:#fff;border-radius:999px;padding:9px 18px;font:13px ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.cc-sound.ask{border-color:#ffab87;background:#d97757;font-weight:600}
.cc-sound:focus-visible{outline:2px solid #ffab87;outline-offset:2px}
.cc-skip:focus-visible{outline:2px solid #ffab87;outline-offset:2px}
.cc-progress{position:absolute;left:0;bottom:7vh;height:2px;width:0;background:linear-gradient(90deg,#ff8a65,#f48fb1)}
@media (max-width:620px){.cc-title{top:calc(7vh + 66px)}}
`;

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const between = (t, a, b, fade = 0.35) => smooth((t - a) / fade) * (1 - smooth((t - b) / fade));

/* ---------- sound: synthesised in the browser, no audio files ---------- */
const MUTE_KEY = "claudia_intro_muted_v1";

function createSoundtrack() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx;
  try { ctx = new AC(); } catch (e) { return null; }
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (e) {}

  const master = ctx.createGain();
  master.gain.value = muted ? 0 : 2.2;
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  function envelope(at, dur, peak, attack) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(master);
    return g;
  }
  function tone(freq, dur, peak, { type = "sine", delay = 0, attack = 0.01, to } = {}) {
    const at = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    o.connect(envelope(at, dur, peak, attack));
    o.start(at); o.stop(at + dur + 0.05);
  }
  function hiss(dur, peak, freq, { delay = 0, attack = 0.005, to } = {}) {
    const at = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    src.buffer = noise;
    f.type = "bandpass"; f.Q.value = 1.2;
    f.frequency.setValueAtTime(freq, at);
    if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
    src.connect(f).connect(envelope(at, dur, peak, attack));
    src.start(at); src.stop(at + dur + 0.05);
  }

  /* score, timed to the shots, subtitles and terminal */
  const cues = [];
  const cue = (at, play) => cues.push({ at, play });
  const chords = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 66], [48, 55, 64, 74], [41, 48, 57, 67], [48, 55, 64, 72]];
  SHOTS.forEach((shot, i) => {
    const dur = (SHOTS[i + 1] ? SHOTS[i + 1].at : END) - shot.at + 0.8;
    cue(shot.at, () => chords[i].forEach((n) => tone(hz(n), dur, 0.045, { type: "triangle", attack: 0.9 })));
    if (i) cue(shot.at, () => hiss(0.7, 0.05, 300, { to: 2400, attack: 0.35 }));
    for (let k = 0, at = shot.at + 0.5; at < shot.at + dur - 1.2; k++, at += 0.55) {
      const note = chords[i][[1, 2, 3, 2][k % 4]] + 12;
      cue(at, () => tone(hz(note), 0.9, 0.035));
    }
  });
  // a soft "voice" for each character: short pitched syllables
  LINES.forEach(([at, , who, text]) => {
    if (!who || who === "claudia-cli") return;
    const base = who === "Claudia" ? 520 : 250;
    const count = Math.min(14, Math.ceil(text.length / 4));
    for (let i = 0; i < count; i++) {
      const pitch = base * [1, 1.12, 0.94, 1.26, 1.06][(i * 3 + text.length) % 5];
      cue(at + i * 0.12, () => tone(pitch, 0.1, 0.09, { type: "triangle", to: pitch * 0.92 }));
    }
  });
  TERMINAL.forEach(([at, text]) => {
    for (let i = 0; i < Math.min(text.length, 26); i += 2) cue(at + i / 34, () => hiss(0.03, 0.09, 2600 + Math.random() * 1400));
  });
  FILES.forEach(([at], i) => cue(at, () => tone(hz(76 + i * 2), 0.18, 0.07, { to: hz(83 + i * 2) })));
  for (let i = 0; i < 5; i++) cue(15.5 + i * 0.45, () => { tone(hz(60 + [0, 4, 7, 11, 12][i]), 0.5, 0.11); hiss(0.2, 0.05, 900); });
  cue(20.15, () => { // high five
    hiss(0.16, 0.5, 1500);
    tone(150, 0.2, 0.25, { to: 70 });
    [84, 88, 91, 96].forEach((n, i) => tone(hz(n), 0.8, 0.07, { delay: 0.06 + i * 0.07 }));
  });
  [72, 76, 79, 84, 88].forEach((n, i) => cue(22 + i * 0.28, () => tone(hz(n), 1.8, 0.09)));
  cue(23.6, () => [60, 67, 76, 83].forEach((n) => tone(hz(n), 3.2, 0.06, { type: "triangle", attack: 0.6 })));
  cues.sort((a, b) => a.at - b.at);

  let next = 0;
  return {
    get running() { return ctx.state === "running"; },
    get muted() { return muted; },
    onChange(fn) { ctx.addEventListener("statechange", fn); },
    resume() { return ctx.resume(); },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) {}
      master.gain.setTargetAtTime(muted ? 0 : 2.2, ctx.currentTime, 0.05);
    },
    rewind() { next = 0; },
    /* play whatever is due at scene time t; skip anything already well in the past */
    update(t) {
      while (next < cues.length && cues[next].at <= t) {
        const c = cues[next++];
        if (ctx.state === "running" && t - c.at < 0.4) c.play();
      }
    },
    stop() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      setTimeout(() => ctx.close().catch(() => {}), 700);
    },
  };
}

export function playCutscene(THREE, options = {}) {
  const host = options.container || document.body;
  const root = document.createElement("div");
  root.className = "cc-root";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Claudia and Claude opening cutscene");
  root.innerHTML = `<style>${CSS}</style><div class="cc-bar" style="top:0"></div><div class="cc-bar" style="bottom:0"></div>
    <div class="cc-title"><h1>Claudia &amp; Claude</h1><p>Partners, side by side.</p></div>
    <div class="cc-sub" aria-live="polite"></div><div class="cc-progress"></div>
    <button type="button" class="cc-sound" hidden></button>
    <button type="button" class="cc-skip">Skip intro ›</button>`;
  host.appendChild(root);
  const $ = (s) => root.querySelector(s);

  let renderer = null, raf = 0, finished = false, resize = () => {};
  const sound = createSoundtrack();
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  function finish() {
    if (finished) return;
    finished = true;
    if (sound) sound.stop();
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", onKey, true);
    root.style.opacity = "0";
    root.style.pointerEvents = "none";
    setTimeout(() => {
      disposables.forEach((d) => d.dispose && d.dispose());
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
      root.remove();
      options.onDone && options.onDone();
    }, 700);
  }
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); finish(); } };
  window.addEventListener("keydown", onKey, true);
  $(".cc-skip").addEventListener("click", finish);
  $(".cc-skip").focus({ preventScroll: true });

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    finish();
    return { skip: finish, seek() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  root.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1a1024");
  scene.fog = new THREE.Fog("#1a1024", 14, 30);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  /* ---------- helpers ---------- */
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const mat = (color, extra = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...extra }));
  const flat = (extra) => keep(new THREE.MeshBasicMaterial({ toneMapped: false, ...extra }));
  function mesh(geo, material, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
    const m = new THREE.Mesh(keep(geo), material);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    parent.add(m);
    return m;
  }
  const ball = (r, material, x, y, z, parent, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(new THREE.SphereGeometry(r, 32, 24), material, x, y, z, parent);
    m.scale.set(sx, sy, sz);
    return m;
  };
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return { g: c.getContext("2d"), t, w, h };
  }
  function rounded(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  const glowTex = canvas(128, 128);
  {
    const g = glowTex.g, grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.35, "rgba(255,255,255,.35)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  }
  function glow(color, size, x, y, z, opacity = 0.7, parent = scene) {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex.t, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s);
    return s;
  }

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight("#c9c2ff", "#4a2a22", 1.15));
  const key = new THREE.DirectionalLight("#ffe0c8", 1.9);
  key.position.set(2.5, 6, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -2 });
  scene.add(key);
  for (const [color, x, y, z, power] of [["#ff6f91", -3.4, 2.8, -0.4, 9], ["#7d9dff", 3.4, 2.8, -0.4, 9], ["#ffb070", 0, 1.5, 0.75, 1.2]]) {
    const l = new THREE.PointLight(color, power, 9);
    l.position.set(x, y, z); scene.add(l);
  }

  /* ---------- room ---------- */
  const planks = canvas(512, 512);
  for (let i = 0; i < 16; i++) {
    planks.g.fillStyle = `hsl(${16 + (i % 3) * 3} 34% ${19 + ((i * 7) % 5) * 1.6}%)`;
    planks.g.fillRect(i * 32, 0, 31, 512);
    planks.g.fillStyle = "#0004";
    planks.g.fillRect(i * 32, (i * 137) % 512, 31, 3);
  }
  planks.t.wrapS = planks.t.wrapT = THREE.RepeatWrapping;
  planks.t.repeat.set(4, 4);
  mesh(new THREE.PlaneGeometry(30, 30), mat("#ffffff", { map: planks.t, roughness: 0.8 })).rotation.x = -Math.PI / 2;
  mesh(new THREE.CircleGeometry(2.9, 64), mat("#5b2f52", { roughness: 1 }), 0, 0.01, 0.2).rotation.x = -Math.PI / 2;
  mesh(new THREE.PlaneGeometry(30, 14), mat("#2b1c3a", { roughness: 1 }), 0, 7, -4.2);

  // arched window onto a dusk sky
  const sky = canvas(1024, 1024);
  {
    const g = sky.g, grad = g.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, "#161a45"); grad.addColorStop(0.45, "#5b3a80"); grad.addColorStop(0.72, "#e8708a"); grad.addColorStop(1, "#ffc28a");
    g.fillStyle = grad; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.14})`; g.fillRect((i * 389) % 1024, (i * 211) % 520, i % 7 ? 2 : 4, i % 7 ? 2 : 4); }
    g.fillStyle = "#fff2dd"; g.shadowColor = "#ffe9c8"; g.shadowBlur = 50;
    g.beginPath(); g.arc(742, 250, 62, 0, 7); g.fill(); g.shadowBlur = 0;
    for (let i = 0, x = 0; x < 1024; i++) {
      const w = 46 + ((i * 37) % 60), h = 110 + ((i * 97) % 210);
      g.fillStyle = "#24163a"; g.fillRect(x, 1024 - h, w, h);
      g.fillStyle = "#ffd48a";
      for (let y = 1024 - h + 14; y < 1010; y += 26) for (let dx = 8; dx < w - 10; dx += 18) if ((dx * 7 + y * 3 + i) % 5 < 2) g.fillRect(x + dx, y, 7, 10);
      x += w + 6;
    }
  }
  const arch = new THREE.Shape();
  arch.moveTo(-2.7, 0); arch.lineTo(2.7, 0); arch.lineTo(2.7, 2.5); arch.absarc(0, 2.5, 2.7, 0, Math.PI, false); arch.lineTo(-2.7, 0);
  const archGeo = new THREE.ShapeGeometry(arch, 48);
  const uv = archGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 2.7) / 5.4, uv.getY(i) / 5.2);
  mesh(archGeo, flat({ map: sky.t, color: "#d8d0dc", fog: false }), 0, 0.5, -4.17, scene, false);
  const frameMat = mat("#d9b7a0", { roughness: 0.5 });
  mesh(new THREE.TorusGeometry(2.72, 0.07, 12, 64, Math.PI), frameMat, 0, 3.0, -4.12);
  for (const x of [-2.72, -0.9, 0.9, 2.72]) mesh(new THREE.BoxGeometry(Math.abs(x) > 2 ? 0.14 : 0.06, Math.abs(x) > 2 ? 2.5 : 5.05, 0.08), frameMat, x, Math.abs(x) > 2 ? 1.75 : 3.0, -4.12);
  mesh(new THREE.BoxGeometry(5.7, 0.06, 0.08), frameMat, 0, 3.0, -4.12);

  // string lights
  for (let i = 0; i <= 26; i++) {
    const x = -5.2 + i * 0.4, y = 5.0 - Math.sin((i % 13) / 13 * Math.PI) * 0.35;
    ball(0.035, flat({ color: "#ffe3ae" }), x, y, -3.7);
    glow("#ffb257", 0.32, x, y, -3.68, 0.55);
  }
  // plants and lamp
  for (const [x, s] of [[-3.9, 1.15], [3.95, 0.95]]) {
    mesh(new THREE.CylinderGeometry(0.34 * s, 0.25 * s, 0.6 * s, 24), mat("#c96f4a"), x, 0.3 * s, -2.4);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, lift = 0.75 + (i % 4) * 0.22;
      const leaf = ball(0.2 * s, mat(i % 2 ? "#3f7d5a" : "#4f9a6c"), x + Math.cos(a) * 0.3 * s, lift * s, -2.4 + Math.sin(a) * 0.3 * s, scene, 0.55, 1.7, 0.2);
      leaf.rotation.set(Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7);
    }
  }

  /* ---------- floating CLI + workspace panels ---------- */
  function panel(tex, w, h, x, y, z, ry, edge) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z); grp.rotation.y = ry; scene.add(grp);
    mesh(new THREE.PlaneGeometry(w, h), flat({ map: tex.t, transparent: true, fog: false }), 0, 0, 0, grp, false);
    glow(edge, w * 1.7, 0, 0, -0.1, 0.28, grp);
    return grp;
  }
  const term = canvas(768, 512), files = canvas(512, 512);
  const termPanel = panel(term, 1.8, 1.2, -2.15, 2.75, -1.1, 0.32, "#ff6f91");
  const filePanel = panel(files, 1.2, 1.2, 2.2, 2.75, -1.1, -0.32, "#7d9dff");
  function frameCard(c, title) {
    const g = c.g;
    g.clearRect(0, 0, c.w, c.h);
    rounded(g, 3, 3, c.w - 6, c.h - 6, 26); g.fillStyle = "#15101ff2"; g.fill();
    g.lineWidth = 4; g.strokeStyle = "#ffffff30"; g.stroke();
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(34 + i * 30, 36, 9, 0, 7); g.fill(); });
    g.fillStyle = "#a99db8"; g.font = "600 24px ui-sans-serif, system-ui, sans-serif"; g.fillText(title, 130, 44);
  }
  function paintPanels(t) {
    frameCard(term, "claudia — cli");
    let g = term.g;
    g.font = "29px ui-monospace, Menlo, Consolas, monospace";
    let y = 104;
    for (const [at, text] of TERMINAL.filter(([at]) => t >= at).slice(-9)) {
      g.fillStyle = text[0] === "$" ? "#ffe3d3" : text[0] === "♥" ? "#ff8fab" : "#8ee6a8";
      g.fillText(text.slice(0, Math.floor((t - at) * 34)), 30, y);
      y += 46;
    }
    if (Math.floor(t * 2) % 2 === 0 && y < 500) { g.fillStyle = "#ffab87"; g.fillRect(30, y - 24, 15, 29); }
    term.t.needsUpdate = true;

    frameCard(files, "workspace");
    g = files.g;
    g.font = "32px ui-monospace, Menlo, Consolas, monospace";
    FILES.filter(([at]) => t >= at).forEach(([at, name], i) => {
      const fresh = i > 0 && t - at < 1;
      if (fresh) { rounded(g, 24, 80 + i * 68, 464, 54, 12); g.fillStyle = "#ff8a6540"; g.fill(); }
      g.fillStyle = i ? "#f3ecff" : "#ffab87";
      g.fillText((i ? "   " : "▾ ") + name, 40, 117 + i * 68);
    });
    files.t.needsUpdate = true;
  }

  /* ---------- desk ---------- */
  const wood = mat("#8a5540", { roughness: 0.45 });
  mesh(new THREE.BoxGeometry(4.3, 0.12, 0.95), wood, 0, 1.14, 0.72);
  mesh(new THREE.BoxGeometry(4.0, 0.72, 0.06), mat("#4a2c33"), 0, 0.72, 1.05);
  for (const x of [-2.02, 2.02]) mesh(new THREE.BoxGeometry(0.1, 1.08, 0.82), wood, x, 0.54, 0.72);
  for (const [x, color] of [[-0.82, "#ff8fab"], [0.82, "#ffb487"]]) {
    const lid = mesh(new THREE.BoxGeometry(0.72, 0.42, 0.035), mat("#cfc6d8", { metalness: 0.55, roughness: 0.35 }), x, 1.4, 1.03);
    lid.rotation.x = 0.16;
    mesh(new THREE.CircleGeometry(0.06, 32), flat({ color }), 0, 0, 0.019, lid, false);
    glow(color, 0.42, 0, 0, 0.03, 0.6, lid);
    mesh(new THREE.BoxGeometry(0.72, 0.03, 0.42), mat("#b8aec4", { metalness: 0.5 }), x, 1.215, 0.82);
  }
  const mugs = [[-1.7, "#ff8fab"], [1.7, "#ffb487"]].map(([x, c]) => {
    mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.22, 24), mat(c), x, 1.31, 0.66);
    mesh(new THREE.TorusGeometry(0.065, 0.02, 10, 24), mat(c), x + Math.sign(x) * 0.12, 1.31, 0.66);
    return [0, 1, 2].map((i) => ({ s: glow("#ffffff", 0.14, x, 1.5, 0.66, 0.2), x, i }));
  }).flat();

  /* ---------- characters ---------- */
  const skin = mat("#ffd3bd", { roughness: 0.8 });
  const dark = mat("#2b1620", { roughness: 0.25 });
  const white = flat({ color: "#ffffff" });
  const R = 0.4; // head radius

  function limb(radius, material) {
    const m = mesh(new THREE.CylinderGeometry(radius * 0.85, radius, 1, 16), material);
    const caps = [ball(radius, material), ball(radius * 0.85, material)];
    return (a, b) => {
      const d = b.clone().sub(a), len = d.length();
      m.position.copy(a).addScaledVector(d, 0.5);
      m.scale.set(1, len, 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      caps[0].position.copy(a); caps[1].position.copy(b);
    };
  }

  function character({ x, side, sweater, hairColor, isClaudia }) {
    const cloth = mat(sweater, { roughness: 0.95 });
    const hair = mat(hairColor, { roughness: 0.5 });
    const profile = [[0.001, 0], [0.36, 0.02], [0.33, 0.25], [0.31, 0.45], [0.34, 0.6], [0.24, 0.75], [0.12, 0.8], [0.001, 0.81]].map(([px, py]) => new THREE.Vector2(px, py));
    const body = new THREE.Group(); body.position.set(x, 0.88, 0); scene.add(body);
    mesh(new THREE.LatheGeometry(profile, 40), cloth, 0, 0, 0, body).scale.z = 0.72;
    mesh(new THREE.TorusGeometry(0.13, 0.04, 12, 32), cloth, 0, 0.78, 0, body).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 20), skin, 0, 0.84, 0, body);
    // chair
    mesh(new THREE.BoxGeometry(0.82, 1.05, 0.12), mat("#3a2b4a"), x, 1.15, -0.38);
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 12), dark, x, 0.4, -0.2);

    const head = new THREE.Group(); head.position.set(x, 2.02, 0.02); scene.add(head);
    ball(R, skin, 0, 0, 0, head);
    for (const s of [-1, 1]) ball(0.07, skin, s * R * 0.98, -0.04, 0, head, 0.6, 1, 0.8);
    // hair: a cap tilted back, plus a fringe
    const cap = mesh(new THREE.SphereGeometry(R * 1.07, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.015, -0.02, head);
    cap.rotation.x = -0.42;
    const back = mesh(new THREE.SphereGeometry(R * 1.06, 32, 20, Math.PI, Math.PI, 0, Math.PI * (isClaudia ? 0.8 : 0.66)), hair, 0, 0, -0.03, head);
    back.material.side = THREE.DoubleSide;
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      const tuft = ball(0.16, hair, u * 0.27, 0.3 - u * u * 0.09 + (isClaudia ? 0 : Math.sin(i * 2.1) * 0.02), 0.25 - u * u * 0.08, head, 0.95, isClaudia ? 0.6 : 0.5, 0.55);
      tuft.rotation.z = isClaudia ? -u * 0.55 - 0.18 : 0.45 - u * 0.2;
    }
    if (isClaudia) {
      for (const s of [-1, 1]) {
        mesh(new THREE.CapsuleGeometry(0.11, 0.48, 8, 20), hair, s * 0.37, -0.28, -0.07, head).rotation.z = s * 0.1;
        mesh(new THREE.ConeGeometry(0.09, 0.18, 20), mat("#ffc1d1"), 0.22 + s * 0.085, 0.39, 0.14, head).rotation.z = s * Math.PI / 2;
      }
      ball(0.045, mat("#ff8fab"), 0.22, 0.39, 0.14, head);
      mesh(new THREE.CapsuleGeometry(0.19, 0.4, 8, 20), hair, 0, -0.28, -0.24, head).scale.z = 0.6;
    } else {
      for (let i = 0; i < 6; i++) ball(0.13, hair, Math.cos(i * 1.7) * 0.17, 0.37 + (i % 2) * 0.04, Math.sin(i * 1.7) * 0.14 - 0.02, head, 1, 0.75, 1);
      const phones = mat("#f2e8e0", { roughness: 0.3 });
      mesh(new THREE.TorusGeometry(0.2, 0.028, 10, 32, Math.PI), phones, 0, 0.74, 0.07, body).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) ball(0.085, phones, s * 0.2, 0.73, 0.09, body, 0.7, 1, 1);
    }

    // face
    const onFace = (px, py, lift = 0) => V(px, py, Math.sqrt(R * R - px * px - py * py) + lift);
    const eyes = [-1, 1].map((s) => {
      const open = new THREE.Group(); open.position.copy(onFace(s * 0.135, -0.015)); head.add(open);
      ball(0.058, dark, 0, 0, 0, open, 1, 1.3, 0.5);
      ball(0.019, white, 0.018, 0.03, 0.03, open);
      ball(0.009, white, -0.018, -0.024, 0.029, open);
      if (isClaudia) for (const k of [0, 1]) {
        const lash = mesh(new THREE.CapsuleGeometry(0.008, 0.045, 4, 8), dark, s * (0.062 + k * 0.004), 0.048 - k * 0.035, 0.012, open);
        lash.rotation.z = s * (-0.95 - k * 0.4);
      }
      const happy = mesh(new THREE.TorusGeometry(0.052, 0.013, 8, 20, Math.PI), dark, 0, 0, 0, head);
      happy.position.copy(onFace(s * 0.135, -0.03, 0.008));
      const brow = mesh(new THREE.CapsuleGeometry(0.011, 0.065, 4, 8), hair, 0, 0, 0, head);
      brow.position.copy(onFace(s * 0.135, 0.11, 0.008)); brow.rotation.z = Math.PI / 2 - s * 0.1;
      const blush = mesh(new THREE.CircleGeometry(0.062, 24), flat({ color: "#ff6f86", transparent: true, opacity: 0.38, depthWrite: false }), 0, 0, 0, head, false);
      blush.position.copy(onFace(s * 0.23, -0.11, 0.008)); blush.lookAt(blush.position.clone().multiplyScalar(2));
      blush.scale.y = 0.6;
      return { open, happy };
    });
    const smile = mesh(new THREE.TorusGeometry(0.066, 0.013, 8, 24, Math.PI * 0.8), dark, 0, 0, 0, head);
    smile.position.copy(onFace(0, -0.115, 0.01)); smile.rotation.z = Math.PI * 1.1;
    const mouth = ball(0.045, mat("#7a2338"), 0, 0, 0, head, 1, 1, 0.35);
    mouth.position.copy(onFace(0, -0.16, 0.002));

    const arms = [-1, 1].map((s) => ({
      s, shoulder: V(x + s * 0.25, 1.47, 0), upper: limb(0.095, cloth), lower: limb(0.078, cloth),
      hand: ball(0.082, skin), pos: V(x + s * 0.2, 1.29, 0.62),
    }));
    return { x, side, head, body, eyes, smile, mouth, arms, isClaudia };
  }

  const claudia = character({ x: -0.82, side: 1, sweater: "#e2607c", hairColor: "#8a2f45", isClaudia: true });
  const claude = character({ x: 0.82, side: -1, sweater: "#d9774f", hairColor: "#4a2a1e", isClaudia: false });

  /* ---------- holographic website, hearts, sparks, dust ---------- */
  const holo = new THREE.Group(); holo.position.set(0, 3.08, -0.5); scene.add(holo);
  const blocks = [[1.5, 0.11, 0, 0.42, "#ff8a65"], [1.5, 0.42, 0, 0.11, "#f48fb1"], [0.46, 0.32, -0.52, -0.31, "#8fb3ff"], [0.46, 0.32, 0, -0.31, "#b39ddb"], [0.46, 0.32, 0.52, -0.31, "#80cbc4"]]
    .map(([w, h, x, y, color], i) => ({ x, y, i, m: mesh(new THREE.BoxGeometry(w, h, 0.03), flat({ color, transparent: true, opacity: 0, depthWrite: false }), x, y, 0, holo, false) }));
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -1);
  heartShape.bezierCurveTo(-1.6, 0.1, -0.9, 1.3, 0, 0.45);
  heartShape.bezierCurveTo(0.9, 1.3, 1.6, 0.1, 0, -1);
  const heartGeo = keep(new THREE.ExtrudeGeometry(heartShape, { depth: 0.35, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 3 }));
  const heartMat = mat("#ff6f91", { emissive: "#ff3f70", emissiveIntensity: 0.8 });
  const hearts = Array.from({ length: 18 }, (_, i) => {
    const h = new THREE.Mesh(heartGeo, heartMat); h.visible = false; scene.add(h);
    return { h, off: (i * 0.61) % 3, x: Math.sin(i * 7.3) * 1.5, z: Math.cos(i * 3.1) * 0.35 - 0.15, size: 0.035 + (i % 3) * 0.018 };
  });
  const sparks = Array.from({ length: 22 }, () => glow("#ffd58a", 0.16, 0, 0, 0, 0));
  const flash = glow("#ffe2b0", 1.3, 0, 2.02, 0.5, 0);
  const pts = new Float32Array(360 * 3);
  for (let i = 0; i < 360; i++) pts.set([(Math.random() - 0.5) * 12, Math.random() * 6, Math.random() * 7 - 3.5], i * 3);
  const dustGeo = keep(new THREE.BufferGeometry());
  dustGeo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
  const dust = new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({ color: "#ffd6bd", map: glowTex.t, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })));
  scene.add(dust);

  /* ---------- acting ---------- */
  function act(c, t, dt) {
    const s = c.side; // +1: partner is to the right
    const speaking = LINES.some(([a, b, who]) => who === (c.isClaudia ? "Claudia" : "Claude") && t > a && t < b - 0.5);
    const partnerSpeaking = LINES.some(([a, b, who]) => who === (c.isClaudia ? "Claude" : "Claudia") && t > a && t < b);
    const five = between(t, 19.7, 21.1, 0.4);
    const love = smooth((t - 21.6) / 0.8);
    const happy = love > 0.5 || (t > 20.3 && t < 21.4) || (partnerSpeaking && t > 12);
    const blink = (t + (s > 0 ? 0 : 1.3)) % 3.2 < 0.12;
    for (const e of c.eyes) {
      e.open.visible = !happy; e.happy.visible = happy;
      e.open.scale.y = blink ? 0.12 : 1;
    }
    const talk = speaking ? Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3)) : 0;
    c.mouth.visible = talk > 0.15;
    c.smile.visible = !c.mouth.visible;
    c.mouth.scale.set(1, 0.25 + talk, 0.35);

    const look = s * (0.55 * between(t, 11.9, 14.8, 0.6) * (c.isClaudia ? 1 : 0.6) + 0.55 * five + 0.3 * between(t, 15.3, 18.8, 0.8) + 0.18 * love);
    const k = 1 - Math.exp(-dt * 7);
    c.head.rotation.y += (look - c.head.rotation.y) * k;
    c.head.rotation.z = Math.sin(t * 1.4 + s) * 0.03 - s * 0.17 * love;
    c.head.position.x = c.x + s * 0.3 * love;
    c.head.position.y = 2.02 + Math.sin(t * 2.1 + s) * 0.012 - love * 0.02;
    c.body.rotation.z = -s * 0.13 * love;
    c.body.scale.y = 1 + Math.sin(t * 2.1 + s) * 0.008;

    for (const a of c.arms) {
      const inner = a.s === s; // the arm next to the partner
      const typing = t > 15.3 && t < 19.3;
      const tap = typing ? Math.max(0, Math.sin(t * (17 + a.s * 3) + s)) * 0.06 : 0;
      let goal = V(c.x + a.s * 0.19, 1.29 + tap, 0.64);
      const wave = c.isClaudia && a.s === -1 ? between(t, 8.3, 10.6) : !c.isClaudia && a.s === 1 ? between(t, 12.1, 13.6) : 0;
      goal.lerp(V(c.x + a.s * (0.62 + Math.sin(t * 10) * 0.11), 2.0, 0.3), wave);
      if (inner) {
        goal.lerp(V(-s * 0.09, 2.02, 0.42), five);
        goal.lerp(V(-s * 0.075, 1.36, 0.72), love); // holding hands on the desk
      }
      a.pos.lerp(goal, k * 1.3 > 1 ? 1 : k * 1.3);
      const elbow = a.shoulder.clone().lerp(a.pos, 0.5).add(V(a.s * 0.16, -0.14, -0.02));
      a.upper(a.shoulder, elbow);
      a.lower(elbow, a.pos);
      a.hand.position.copy(a.pos);
    }
  }

  resize = () => {
    const w = root.clientWidth || window.innerWidth, h = root.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  const target = V();
  let t = 0, last = performance.now(), painted = -1, line = -2;

  function draw(dt) {
    let i = SHOTS.length - 1;
    while (i > 0 && t < SHOTS[i].at) i--;
    const sh = SHOTS[i];
    const k = smooth((t - sh.at) / ((SHOTS[i + 1] ? SHOTS[i + 1].at : END) - sh.at));
    camera.position.fromArray(sh.p0).lerp(V().fromArray(sh.p1), k);
    target.fromArray(sh.l0).lerp(V().fromArray(sh.l1), k);
    // narrow screens: back away until the shot's subject fits
    const offset = camera.position.clone().sub(target);
    const need = sh.w / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    if (need > offset.length()) camera.position.copy(target).add(offset.setLength(need));
    camera.lookAt(target);

    act(claudia, t, dt);
    act(claude, t, dt);

    blocks.forEach(({ m, x, y, i: n }) => {
      const p = smooth((t - 15.5 - n * 0.45) / 0.8);
      m.material.opacity = p * 0.85 * (1 - smooth((t - 19.3) / 0.8));
      m.position.set(x * (1 + (1 - p) * 1.6), y + (1 - p) * (n % 2 ? 0.8 : -0.8), 0);
    });
    holo.rotation.y = Math.sin(t * 0.9) * 0.14;
    termPanel.position.y = 2.75 + Math.sin(t * 1.1) * 0.03;
    filePanel.position.y = 2.75 + Math.sin(t * 1.1 + 2) * 0.03;

    const burst = (t - 20.15) / 1.1;
    flash.material.opacity = burst > 0 && burst < 1 ? (1 - burst) * 0.9 : 0;
    sparks.forEach((sp, n) => {
      const a = n * 2.39, r = Math.max(0, burst) * (0.5 + (n % 5) * 0.14);
      sp.position.set(Math.cos(a) * r, 2.04 + Math.sin(a) * r - burst * burst * 0.25, 0.45);
      sp.material.opacity = burst > 0 && burst < 1 ? 1 - burst : 0;
    });
    hearts.forEach(({ h, off, x, z, size }) => {
      const age = t - 22 - off * 0.4;
      h.visible = age > 0;
      const life = (age * 0.5) % 2.4;
      h.position.set(x + Math.sin(t * 2 + off) * 0.1, 2.3 + life * 0.75, z);
      h.scale.setScalar(size * smooth(life * 3) * (1 - smooth((life - 1.8) / 0.6)));
      h.rotation.y = Math.sin(t * 2 + off) * 0.6;
    });
    mugs.forEach(({ s, x, i: n }) => {
      const life = (t * 0.4 + n / 3) % 1;
      s.position.set(x + Math.sin(life * 6 + n) * 0.03, 1.46 + life * 0.45, 0.66);
      s.material.opacity = Math.sin(life * Math.PI) * 0.16;
    });
    dust.position.y = Math.sin(t * 0.3) * 0.15;
    dust.rotation.y = t * 0.012;

    if (Math.abs(t - painted) > 1 / 20) { paintPanels(t); painted = t; }

    const li = LINES.findIndex(([a, b]) => t >= a && t < b);
    if (li !== line) {
      line = li;
      const sub = $(".cc-sub");
      sub.style.opacity = li < 0 ? "0" : "1";
      if (li >= 0) sub.innerHTML = (LINES[li][2] ? `<b>${LINES[li][2]}</b>` : "") + LINES[li][3];
    }
    $(".cc-title").style.opacity = String(smooth((t - 22.4) / 1.2));
    $(".cc-progress").style.width = Math.min(100, (t / END) * 100) + "%";
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (finished) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    t += dt;
    draw(dt);
    if (sound) sound.update(t);
    if (t >= END) return finish();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  /* Browsers block audio until the visitor interacts, so ask for one tap, then start over with sound. */
  if (sound) {
    const button = $(".cc-sound");
    const label = () => {
      if (finished) return;
      button.hidden = false;
      button.classList.toggle("ask", !sound.running);
      button.textContent = !sound.running ? "🔊 Tap for sound" : sound.muted ? "🔇 Sound off" : "🔊 Sound on";
    };
    const enable = () => sound.resume().then(() => {
      if (sound.muted) sound.toggle();
      t = 0; line = -2; painted = -1; sound.rewind(); label();
    });
    button.addEventListener("click", () => {
      if (!sound.running) return enable();
      sound.toggle(); label();
    });
    renderer.domElement.addEventListener("click", () => { if (!sound.running) enable(); });
    sound.onChange(label);
    sound.resume().catch(() => {});
    setTimeout(label, 250);
  }

  return { skip: finish, seek: (s) => { t = s; if (!finished) draw(10); } };
}
