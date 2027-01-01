/* The black hole stage behind the new chat and login pages.
   It follows the element marked [data-hero] and sleeps while a chat is open. */
import * as THREE from "three";
import { createGalaxy, createStars } from "./galaxy.js";
import { createCore } from "./core.js";
import { createDebris } from "./debris.js";
import { createEffects } from "./effects.js";
import { nebulaVertex, nebulaFragment } from "./shaders.js";

export function start(hero) {
  const host = document.getElementById("main") || document.body;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = Math.min(screen.width, screen.height) < 600 || innerWidth < 700;

  const canvas = document.createElement("canvas");
  canvas.id = "scene3d";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  const ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const HOME_Z = 16;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.z = HOME_Z;

  const nebulaUniforms = { uTime: { value: 0 }, uAspect: { value: 1 } };
  const nebula = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: nebulaVertex, fragmentShader: nebulaFragment, uniforms: nebulaUniforms, depthWrite: false })
  );
  nebula.frustumCulled = false;
  nebula.renderOrder = -1;

  const light = new THREE.DirectionalLight(0xffd9c4, 1.6);
  light.position.set(-4, 5, 7);
  const stars = createStars(small ? 500 : 1500);
  const galaxy = createGalaxy(small ? 7000 : 20000);
  const core = createCore(small ? 12 : 24);
  const debris = createDebris(renderer, scene, small ? 40 : 110);
  const effects = createEffects(renderer, scene, camera, small);
  const hole = new THREE.Group();
  hole.add(galaxy, core.group, debris.group);
  scene.add(nebula, stars, hole, light);

  const u = galaxy.material.uniforms;
  const home = { x: 0, y: 0 }, mouse = { x: 0, y: 0, in: false }, look = { x: 0, y: 0 };
  let radius = 1, raf = 0, clock = 0, last = 0, burst = 0, burstAim = 0, energy = 0, spin = 0, dead = false;

  function layout() {
    const box = host.getBoundingClientRect(), spot = hero.getBoundingClientRect();
    const W = Math.max(1, box.width), H = Math.max(1, box.height);
    renderer.setSize(W, H, false);
    effects.setSize(W, H, ratio);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    nebulaUniforms.uAspect.value = u.uAspect.value = camera.aspect;
    const unit = 2 * HOME_Z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / H; // world units per pixel
    // a hidden hero (very short window) still gets a centred, small black hole
    const shown = spot.height > 0;
    home.x = shown ? (spot.left - box.left + spot.width / 2 - W / 2) * unit : 0;
    home.y = shown ? -(spot.top - box.top + spot.height / 2 - H / 2) * unit : H * unit * 0.25;
    radius = Math.max(0.01, shown ? Math.min(spot.height / 2.35, spot.width / 3) * unit : 60 * unit);
    u.uSize.value = ratio * (small ? 2.1 : 2.3) * Math.min(1.25, Math.max(0.75, H / 800));
  }

  function draw(t, dt) {
    const ease = 1 - Math.pow(0.001, dt);
    look.x += (mouse.x - look.x) * ease;
    look.y += (mouse.y - look.y) * ease;
    burst += (burstAim - burst) * (1 - Math.pow(0.0005, dt));
    burstAim *= Math.pow(0.02, dt);
    energy *= Math.pow(0.15, dt);
    spin += dt * (0.12 + energy * 2.5 + burst * 3);

    // dive in on arrival, then let the particles gather into the mark
    const dive = still ? 1 : 1 - Math.pow(1 - Math.min(1, t / 2.6), 3);
    camera.position.z = HOME_Z + (1 - dive) * 22;
    u.uAssemble.value = still ? 1 : THREE.MathUtils.clamp((t - 0.5) / 3, 0, 1);
    u.uTime.value = t * (1 + energy * 0.15);
    u.uBurst.value = burst;
    u.uSpin.value = spin;
    u.uPointer.value.set(mouse.in ? mouse.x : 9, mouse.in ? -mouse.y : 9);

    hole.position.set(home.x, home.y, 0);
    hole.scale.setScalar(radius);
    hole.rotation.set(look.y * 0.22 + (1 - dive) * 0.9, look.x * 0.3, 0);
    core.uniforms.uTime.value = nebulaUniforms.uTime.value = effects.glitch.uTime.value = t;
    core.uniforms.uEnergy.value = Math.min(1, energy + burst);
    core.ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.03 + burst * 1.6);
    core.ring.rotation.set(Math.sin(t * 0.5) * 0.3, Math.cos(t * 0.4) * 0.3, 0);
    stars.position.set(-look.x * 0.5, look.y * 0.35, 0);
    stars.rotation.z = t * 0.004;
    debris.update(t, burst);
    effects.glitch.uAmount.value = burst > 0.04 ? burst : 0;
    effects.render();
  }

  const active = () => !dead && !document.hidden && !document.body.classList.contains("has-chat");
  function loop(now) {
    // wait behind the intro cutscene, so the dive-in plays when it can be seen
    if (document.querySelector(".cc-root, .cc-cover")) { last = 0; return; }
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    clock += dt;
    draw(clock, dt);
  }
  function run(on) {
    if (on === !!raf) return;
    raf = on ? 1 : 0;
    last = 0;
    renderer.setAnimationLoop(on ? loop : null);
  }
  function refresh() {
    if (dead) return;
    canvas.hidden = document.body.classList.contains("has-chat");
    if (!active()) { run(false); return; }
    layout();
    if (still) { draw(4, 0); return; }
    draw(clock, 0);
    run(true);
  }

  host.prepend(canvas);
  const sizes = new ResizeObserver(refresh);
  sizes.observe(host);
  sizes.observe(hero);
  // the greeting block moves when the message box grows, so follow its parent too
  if (hero.parentElement) sizes.observe(hero.parentElement);
  const classes = new MutationObserver(refresh);
  classes.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", refresh);
  addEventListener("resize", refresh);
  if (document.fonts) document.fonts.ready.then(refresh);
  const settle = setTimeout(refresh, 450); // after the workspace pop-up has settled

  if (!still) {
    addEventListener("pointermove", (e) => {
      const box = canvas.getBoundingClientRect();
      if (!box.width) return;
      mouse.x = (e.clientX - box.left) / box.width * 2 - 1;
      mouse.y = (e.clientY - box.top) / box.height * 2 - 1;
      mouse.in = e.pointerType !== "touch";
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { mouse.in = false; });
    hero.addEventListener("click", () => { burstAim = 1; });
    // typing feeds the black hole
    document.addEventListener("input", (e) => {
      if (e.target.matches("textarea, input")) energy = Math.min(1, energy + 0.22);
    });
  }

  canvas.addEventListener("webglcontextlost", () => {
    // fall back to the flat page and free everything
    dead = true;
    run(false);
    clearTimeout(settle);
    sizes.disconnect();
    classes.disconnect();
    document.removeEventListener("visibilitychange", refresh);
    removeEventListener("resize", refresh);
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    debris.dispose();
    effects.dispose();
    renderer.dispose();
    document.body.classList.remove("has-3d");
    canvas.remove();
  });

  document.body.classList.add("has-3d");
  refresh();
}
