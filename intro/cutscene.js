/* Claudia × Claude — 3D opening cutscene.
   One file for the whole site: pass any Three.js (r160+) module in.
   playCutscene(THREE, { onDone }) -> { skip() } */

const SHOTS = [
  // [start, camera from, camera to, look from, look to, fov]
  [0.0, [0, 7.5, 17], [0, 3.4, 10.5], [0, 1.5, 0], [0, 1.7, 0], 42],
  [4.0, [-0.3, 2.2, 2.0], [0.1, 2.08, 1.35], [0, 1.93, -1.0], [0, 1.93, -1.0], 40],
  [7.8, [-0.2, 2.5, 3.9], [-0.9, 2.35, 3.2], [-1.75, 2.05, 0.2], [-1.75, 2.1, 0.2], 36],
  [11.2, [0.2, 2.5, 3.9], [0.9, 2.35, 3.2], [1.75, 2.05, 0.2], [1.75, 2.1, 0.2], 36],
  [14.6, [-4.6, 3.3, 6.4], [2.6, 3.0, 7.0], [0, 2.0, -0.2], [0, 2.2, -0.2], 42],
  [19.0, [0, 2.5, 6.8], [0, 3.1, 9.4], [0, 2.2, 0], [0, 2.45, 0], 42],
];
const END = 23.5;

const LINES = [
  [0.6, 3.8, "", "Somewhere, in a shared workspace…"],
  [4.3, 7.6, "", "claudia-cli  ·  pairing session"],
  [8.0, 11.0, "Claudia", "Ready when you are, partner."],
  [11.4, 14.4, "Claude", "Right beside you. Let's build something lovely."],
  [14.9, 18.8, "Claudia", "I'll shape the scene — you keep the code honest."],
];

const TERMINAL = [
  [4.2, "$ claudia start --partner claude"],
  [5.6, "✓ workspace mounted  ~/our-project"],
  [6.3, "✓ claudia  (design · 3D · front-end)"],
  [6.9, "✓ claude   (review · logic · tests)"],
  [9.2, "$ claudia plan \"a 3D website\""],
  [12.4, "$ claude review --kind"],
  [14.8, "+ index.html   + styles.css"],
  [16.0, "+ scene.js     + app.js"],
  [17.6, "✓ build passed · 0 errors"],
  [19.4, "♥ shipped together"],
];

const CSS = `
.cc-root{position:fixed;inset:0;z-index:2147483000;background:#0b0810;overflow:hidden;opacity:1;transition:opacity .7s;font-family:ui-sans-serif,system-ui,sans-serif;color:#fdf3ea}
.cc-root canvas{display:block;width:100%;height:100%}
.cc-bar{position:absolute;left:0;right:0;height:8vh;background:#000;pointer-events:none}
.cc-sub{position:absolute;left:50%;bottom:11vh;transform:translateX(-50%);width:min(92vw,640px);text-align:center;font-size:clamp(15px,2.4vw,21px);text-shadow:0 2px 12px #000;padding:8px 16px;border-radius:14px;background:#0b0810b0;transition:opacity .25s;pointer-events:none}
.cc-sub b{display:block;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#ff9d76;margin-bottom:4px}
.cc-title{position:absolute;left:0;right:0;top:16vh;text-align:center;opacity:0;pointer-events:none;font-family:ui-serif,Georgia,serif}
.cc-title h1{margin:0;font-weight:500;font-size:clamp(34px,7vw,76px);letter-spacing:-.02em;text-shadow:0 0 40px rgba(255,130,110,.55)}
.cc-title p{margin:6px 0 0;font-size:clamp(13px,2vw,18px);color:#e9c9bd}
.cc-skip{position:absolute;right:18px;top:calc(8vh + 14px);border:1px solid #ffffff40;background:#00000066;color:#fff;border-radius:999px;padding:9px 18px;font:inherit;font-size:13px;cursor:pointer}
.cc-skip:hover,.cc-skip:focus-visible{background:#ffffff22;outline:2px solid #ff9d76}
.cc-progress{position:absolute;left:0;bottom:8vh;height:2px;background:linear-gradient(90deg,#ff8a65,#f48fb1)}
.cc-load{position:absolute;inset:0;display:grid;place-items:center;color:#e9c9bd;font-size:14px}
`;

const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export function playCutscene(THREE, options = {}) {
  const host = options.container || document.body;
  const root = document.createElement("div");
  root.className = "cc-root";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Claudia and Claude opening cutscene");
  root.innerHTML = `<style>${CSS}</style><div class="cc-bar" style="top:0"></div><div class="cc-bar" style="bottom:0"></div>
    <div class="cc-title"><h1>Claudia &amp; Claude</h1><p>Partners. Side by side. Building together.</p></div>
    <div class="cc-sub" aria-live="polite"></div><div class="cc-progress"></div>
    <button type="button" class="cc-skip">Skip intro ›</button>`;
  host.appendChild(root);
  const $ = (s) => root.querySelector(s);

  let renderer = null, raf = 0, finished = false;
  const disposables = [];
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", onKey);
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
  let resize = () => {};
  window.addEventListener("keydown", onKey);
  $(".cc-skip").addEventListener("click", finish);
  $(".cc-skip").focus();

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    finish();
    return { skip: finish };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  root.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#120d1a");
  scene.fog = new THREE.Fog("#120d1a", 13, 30);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);

  const keep = (x) => { disposables.push(x); return x; };
  const mat = (color, extra = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...extra }));
  function mesh(geo, material, x = 0, y = 0, z = 0, parent = scene) {
    const m = new THREE.Mesh(keep(geo), material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function canvasTex(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return { c, g: c.getContext("2d"), t };
  }

  /* lights */
  scene.add(new THREE.HemisphereLight("#b9b4ff", "#2a1410", 0.9));
  const sun = new THREE.DirectionalLight("#ffd2b0", 1.8);
  sun.position.set(3, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -3 });
  scene.add(sun);
  const pink = new THREE.PointLight("#ff6f91", 18, 12); pink.position.set(-4, 3, 1); scene.add(pink);
  const blue = new THREE.PointLight("#6f9bff", 18, 12); blue.position.set(4, 3, 1); scene.add(blue);

  /* room */
  mesh(new THREE.PlaneGeometry(60, 60), mat("#1b1322", { roughness: 0.35, metalness: 0.3 })).rotation.x = -Math.PI / 2;
  const grid = new THREE.GridHelper(40, 40, "#5a3650", "#2e2038");
  grid.position.y = 0.005; scene.add(grid);
  mesh(new THREE.TorusGeometry(5.2, 0.05, 12, 90), mat("#ff8a65", { emissive: "#ff8a65", emissiveIntensity: 1.2 }), 0, 1.4, -5);
  mesh(new THREE.TorusGeometry(5.8, 0.02, 8, 90), mat("#f48fb1", { emissive: "#f48fb1", emissiveIntensity: 1 }), 0, 1.4, -5.1);

  /* shared desk */
  const wood = mat("#6b4434", { roughness: 0.4 });
  mesh(new THREE.BoxGeometry(6.6, 0.14, 1.6), wood, 0, 1.15, -0.55);
  for (const x of [-3.05, 3.05]) mesh(new THREE.BoxGeometry(0.12, 1.1, 1.3), wood, x, 0.55, -0.55);

  /* screens */
  const term = canvasTex(768, 432);
  const codeA = canvasTex(512, 320);
  const codeB = canvasTex(512, 320);
  function screen(tex, w, h, x, y, z, ry) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z); grp.rotation.y = ry; scene.add(grp);
    mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06), mat("#0c0a10", { metalness: 0.6 }), 0, 0, -0.04, grp);
    mesh(new THREE.PlaneGeometry(w, h), keep(new THREE.MeshBasicMaterial({ map: tex.t, toneMapped: false })), 0, 0, 0.001, grp);
    mesh(new THREE.BoxGeometry(0.08, 0.3, 0.06), mat("#222"), 0, -h / 2 - 0.15, -0.05, grp);
  }
  screen(term, 1.7, 0.96, 0, 1.95, -1.0, 0);
  screen(codeA, 1.15, 0.72, -2.55, 1.78, -0.95, 0.38);
  screen(codeB, 1.15, 0.72, 2.55, 1.78, -0.95, -0.38);

  /* characters */
  function faceTexture() { return canvasTex(256, 192); }
  function drawFace(f, mood, blink, lashes) {
    const g = f.g;
    g.clearRect(0, 0, 256, 192);
    g.fillStyle = "#2a1720"; g.strokeStyle = "#2a1720"; g.lineCap = "round"; g.lineWidth = 8;
    for (const x of [76, 180]) {
      if (mood === "happy" || blink) {
        g.beginPath(); g.arc(x, 88, 18, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      } else {
        g.beginPath(); g.ellipse(x, 80, 13, 19, 0, 0, 7); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(x + 4, 72, 5, 0, 7); g.fill(); g.fillStyle = "#2a1720";
      }
      if (lashes) {
        const d = x < 128 ? -1 : 1;
        g.lineWidth = 5; g.beginPath(); g.moveTo(x + d * 14, 66); g.lineTo(x + d * 25, 57); g.stroke(); g.lineWidth = 8;
      }
    }
    g.fillStyle = "rgba(255,105,120,.45)";
    for (const x of [46, 210]) { g.beginPath(); g.ellipse(x, 120, 20, 12, 0, 0, 7); g.fill(); }
    g.beginPath(); g.arc(128, 116, mood === "talk" ? 15 : 24, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    f.t.needsUpdate = true;
  }

  function character({ x, turn, body, hair, accent, isClaudia }) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, 0.35); grp.rotation.y = turn; scene.add(grp);
    const skin = mat("#ffd9c2", { roughness: 0.7 });
    const cloth = mat(body);
    const hairM = mat(hair, { roughness: 0.45 });
    /* chair */
    const chair = mat("#2b2233");
    mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 24), chair, 0, 0.72, 0, grp);
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 12), chair, 0, 0.35, 0, grp);
    mesh(new THREE.BoxGeometry(0.82, 0.95, 0.1), chair, 0, 1.25, -0.44, grp);
    for (const s of [-1, 1]) {
      const thigh = mesh(new THREE.CapsuleGeometry(0.14, 0.34, 6, 12), cloth, s * 0.18, 0.86, 0.28, grp);
      thigh.rotation.x = Math.PI / 2;
      mesh(new THREE.CapsuleGeometry(0.11, 0.5, 6, 12), cloth, s * 0.18, 0.45, 0.55, grp);
      mesh(new THREE.SphereGeometry(0.14, 16, 12), hairM, s * 0.18, 0.12, 0.62, grp).scale.set(1, 0.7, 1.4);
    }
    /* holographic keyboard */
    const keys = mesh(new THREE.BoxGeometry(0.95, 0.03, 0.32), keep(new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.4 })), 0, 1.08, 0.74, grp);
    keys.castShadow = false;
    /* torso */
    mesh(new THREE.CapsuleGeometry(0.36, 0.45, 8, 20), cloth, 0, 1.28, 0, grp);
    const head = new THREE.Group();
    head.position.set(0, 2.14, 0); grp.add(head);
    mesh(new THREE.SphereGeometry(0.44, 40, 32), skin, 0, 0, 0, head);
    const face = faceTexture();
    // face sits on the front (+z) of the head; the camera and screens see it turned outward
    const faceMesh = mesh(
      new THREE.SphereGeometry(0.447, 32, 24, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.62, 1.38),
      keep(new THREE.MeshBasicMaterial({ map: face.t, transparent: true })), 0, 0, 0, head);
    faceMesh.castShadow = false;
    /* hair: cap + back */
    const cap = mesh(new THREE.SphereGeometry(0.475, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.36), hairM, 0, 0.015, -0.02, head);
    cap.rotation.x = -0.28;
    const back = mesh(new THREE.SphereGeometry(0.47, 32, 24, Math.PI, Math.PI, 0, Math.PI * (isClaudia ? 0.8 : 0.62)), hairM, 0, 0, -0.03, head);
    back.scale.set(1.03, 1, 1);
    if (isClaudia) {
      for (const s of [-1, 1]) {
        const lock = mesh(new THREE.CapsuleGeometry(0.11, 0.45, 6, 12), hairM, s * 0.42, -0.18, -0.02, head);
        lock.rotation.z = s * 0.1;
      }
      const bow = mat(accent, { emissive: accent, emissiveIntensity: 0.4 });
      for (const s of [-1, 1]) {
        const c = mesh(new THREE.ConeGeometry(0.1, 0.2, 12), bow, 0.24 + s * 0.1, 0.43, 0.14, head);
        c.rotation.z = s * Math.PI / 2;
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const tuft = mesh(new THREE.ConeGeometry(0.11, 0.26, 12), hairM, -0.14 + i * 0.14, 0.46, 0.08, head);
        tuft.rotation.z = -0.35 + i * 0.1;
      }
    }
    /* chest emblem */
    const glow = mat(accent, { emissive: accent, emissiveIntensity: 1.1 });
    const emblem = new THREE.Group(); emblem.position.set(0, 1.38, -0.37); grp.add(emblem);
    const front = new THREE.Group(); front.position.set(0, 1.38, 0.37); grp.add(front);
    for (const e of [emblem, front]) {
      if (isClaudia) e.add(heart(0.11, glow));
      else for (let i = 0; i < 4; i++) {
        const ray = mesh(new THREE.BoxGeometry(0.035, 0.24, 0.02), glow, 0, 0, 0, e);
        ray.rotation.z = (i * Math.PI) / 4;
      }
    }
    /* arms */
    function arm(s) {
      const pivot = new THREE.Group(); pivot.position.set(s * 0.43, 1.55, 0); grp.add(pivot);
      mesh(new THREE.CapsuleGeometry(0.1, 0.55, 6, 12), cloth, 0, -0.33, 0, pivot);
      mesh(new THREE.SphereGeometry(0.11, 16, 12), skin, 0, -0.72, 0, pivot);
      return pivot;
    }
    return { grp, head, face, left: arm(-1), right: arm(1), lashes: isClaudia, turn };
  }

  function heart(size, material) {
    const s = new THREE.Shape();
    s.moveTo(0, -1);
    s.bezierCurveTo(-1.6, 0.1, -0.9, 1.3, 0, 0.45);
    s.bezierCurveTo(0.9, 1.3, 1.6, 0.1, 0, -1);
    const m = new THREE.Mesh(keep(new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 })), material);
    m.scale.setScalar(size);
    return m;
  }

  /* Both face the camera (+z), angled slightly toward each other. */
  const claudia = character({ x: -1.75, turn: 0.32, body: "#d9596f", hair: "#7a2f3c", accent: "#ff8fab", isClaudia: true });
  const claude = character({ x: 1.75, turn: -0.32, body: "#c96f4a", hair: "#3a2620", accent: "#ffb487", isClaudia: false });

  /* holographic website that assembles above the desk */
  const holo = new THREE.Group(); holo.position.set(0, 3.25, -0.6); scene.add(holo);
  const blocks = [
    [2.5, 0.16, 0, 0.62, "#ff8a65"], [2.5, 0.62, 0, 0.16, "#f48fb1"],
    [0.77, 0.46, -0.86, -0.45, "#8fb3ff"], [0.77, 0.46, 0, -0.45, "#b39ddb"], [0.77, 0.46, 0.86, -0.45, "#80cbc4"],
  ].map(([w, h, x, y, c], i) => {
    const m = mesh(new THREE.BoxGeometry(w, h, 0.04), keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false })), x, y, 0, holo);
    m.castShadow = false;
    return { m, x, y, i };
  });

  /* hearts and dust */
  const heartMat = mat("#ff6f91", { emissive: "#ff4d79", emissiveIntensity: 0.9 });
  const hearts = Array.from({ length: 16 }, (_, i) => {
    const h = heart(0.05 + (i % 3) * 0.025, heartMat);
    h.visible = false; scene.add(h);
    return { h, x: Math.sin(i * 7.3) * 1.3, z: Math.cos(i * 3.1) * 0.6, off: (i * 0.37) % 3 };
  });
  const dustGeo = keep(new THREE.BufferGeometry());
  const pts = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    pts[i * 3] = (Math.random() - 0.5) * 22;
    pts[i * 3 + 1] = Math.random() * 10;
    pts[i * 3 + 2] = (Math.random() - 0.6) * 18;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
  const dust = new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({ color: "#ffc9b0", size: 0.035, transparent: true, opacity: 0.7 })));
  scene.add(dust);

  /* screen painting */
  function paintTerminal(t) {
    const g = term.g;
    g.fillStyle = "#14101c"; g.fillRect(0, 0, 768, 432);
    g.fillStyle = "#231c2e"; g.fillRect(0, 0, 768, 40);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(24 + i * 26, 20, 8, 0, 7); g.fill(); });
    g.font = "26px ui-monospace, Menlo, Consolas, monospace";
    const shown = TERMINAL.filter(([at]) => t >= at).slice(-10);
    let y = 80;
    for (const [at, text] of shown) {
      const typed = text.slice(0, Math.floor((t - at) * 32));
      g.fillStyle = text[0] === "$" ? "#ffd8c4" : text[0] === "♥" ? "#ff8fab" : "#8ee6a8";
      g.fillText(typed, 24, y);
      y += 36;
    }
    if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = "#ffb487"; g.fillRect(24, y - 22, 14, 26); }
    term.t.needsUpdate = true;
  }
  function paintCode(tex, t, hue) {
    const g = tex.g;
    g.fillStyle = "#17121f"; g.fillRect(0, 0, 512, 320);
    const scroll = Math.floor(t * 4);
    for (let i = 0; i < 13; i++) {
      const n = i + scroll;
      g.fillStyle = `hsl(${hue + (n % 4) * 45} 75% 70%)`;
      g.fillRect(24 + ((n * 7) % 3) * 26, 18 + i * 23, 60 + ((n * 53) % 190), 9);
      g.fillStyle = "#6d6480";
      g.fillRect(330 - ((n * 31) % 60), 18 + i * 23, (n * 17) % 90, 9);
    }
    tex.t.needsUpdate = true;
  }

  resize = () => {
    const w = root.clientWidth || window.innerWidth, h = root.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  const a = new THREE.Vector3(), b = new THREE.Vector3(), look = new THREE.Vector3();
  let t = 0, last = performance.now(), lastPaint = -1, subKey = -2;

  function frame(now) {
    if (finished) return;
    t += Math.min(0.1, (now - last) / 1000);
    last = now;

    /* camera */
    let i = SHOTS.length - 1;
    while (i > 0 && t < SHOTS[i][0]) i--;
    const [start, p0, p1, l0, l1, fov] = SHOTS[i];
    const k = smooth((t - start) / ((SHOTS[i + 1] ? SHOTS[i + 1][0] : END) - start));
    camera.position.copy(a.fromArray(p0).lerp(b.fromArray(p1), k));
    look.fromArray(l0).lerp(b.fromArray(l1), k);
    // portrait screens: pull back so both partners stay in frame
    const narrow = Math.max(0, 1.35 - camera.aspect);
    camera.position.sub(look).multiplyScalar(1 + narrow * (i === 0 || i >= 4 ? 1.35 : 0.45)).add(look);
    camera.lookAt(look);
    camera.fov = fov;
    camera.updateProjectionMatrix();

    /* acting */
    const typing = t > 14.6 && t < 19;
    for (const [c, from, to, dir] of [[claudia, 8, 11, 1], [claude, 11.4, 14.4, -1]]) {
      const talking = t > from && t < to;
      const together = t >= 19;
      const blink = (t + (dir > 0 ? 0 : 1.3)) % 3.4 < 0.13;
      drawFace(c.face, together ? "happy" : talking && Math.floor(t * 7) % 2 ? "talk" : "open", blink, c.lashes);
      // turn toward each other while the partner speaks and at the finale
      const toward = together ? 0.45 : (dir > 0 ? t > 11.4 && t < 14.4 : t > 8 && t < 11) ? 0.6 : 0;
      c.head.rotation.y += (toward * dir - c.head.rotation.y) * 0.08;
      c.head.rotation.z = Math.sin(t * 1.6 + dir) * 0.035 - (together ? 0.1 * dir : 0);
      c.head.position.y = 2.14 + Math.sin(t * 2 + dir) * 0.015;
      // negative x rotation swings the hands forward, over the keyboard
      const reach = -0.95;
      let lx = reach, rx = reach, lz = -0.08, rz = 0.08;
      if (typing) { lx += Math.sin(t * 18) * 0.08; rx += Math.cos(t * 21) * 0.08; }
      if (talking) {
        const wave = 2.5 + Math.sin(t * 9) * 0.25;
        if (dir > 0) { rx = 0; rz = wave; } else { lx = 0; lz = -wave; }
      }
      if (together) { if (dir > 0) { rx = 0; rz = 1.5; } else { lx = 0; lz = -1.5; } }
      for (const [limb, x, z] of [[c.left, lx, lz], [c.right, rx, rz]]) {
        limb.rotation.x += (x - limb.rotation.x) * 0.12;
        limb.rotation.z += (z - limb.rotation.z) * 0.12;
      }
    }

    blocks.forEach(({ m, x, y, i: n }) => {
      const p = smooth((t - 15 - n * 0.45) / 0.9);
      m.material.opacity = p * 0.78 * (1 - smooth((t - 19) / 1.5));
      m.position.set(x * (1 + (1 - p) * 1.4), y + (1 - p) * (n % 2 ? 1.2 : -1.2), 0);
    });
    holo.rotation.y = Math.sin(t * 0.8) * 0.12;
    hearts.forEach(({ h, x, z, off }) => {
      h.visible = t > 19.2 + off * 0.3;
      const life = (t * 0.45 + off) % 3;
      h.position.set(x + Math.sin(t * 2 + off) * 0.12, 2.0 + life * 0.8, z + 0.3);
      h.rotation.y = t + off;
    });
    dust.rotation.y = t * 0.015;

    if (t - lastPaint > 1 / 20) { paintTerminal(t); paintCode(codeA, t, 340); paintCode(codeB, t, 20); lastPaint = t; }

    /* overlay */
    const li = LINES.findIndex(([f, to]) => t >= f && t < to);
    if (li !== subKey) {
      subKey = li;
      const sub = $(".cc-sub");
      sub.style.opacity = li < 0 ? "0" : "1";
      if (li >= 0) sub.innerHTML = (LINES[li][2] ? `<b>${LINES[li][2]}</b>` : "") + LINES[li][3];
    }
    $(".cc-title").style.opacity = String(smooth((t - 19.6) / 1.2));
    $(".cc-progress").style.width = Math.min(100, (t / END) * 100) + "%";

    renderer.render(scene, camera);
    if (t >= END) return finish();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return { skip: finish, seek: (s) => { t = s; } };
}
