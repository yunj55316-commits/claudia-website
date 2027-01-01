/* The particle galaxy. Every position is worked out on the GPU, so the CPU does no per-particle work. */
import * as THREE from "three";
import { galaxyVertex, galaxyFragment } from "./shaders.js";

const ARM_RADIUS = 0.15, ARM_HALF = 0.88;

/* a random point in one of the three crossed capsules that make the Claudia mark */
function markPoint() {
  const turn = Math.floor(Math.random() * 3) * Math.PI / 3;
  let x, y, z;
  do {
    x = (Math.random() * 2 - 1) * ARM_RADIUS;
    z = (Math.random() * 2 - 1) * ARM_RADIUS;
    y = (Math.random() * 2 - 1) * (ARM_HALF + ARM_RADIUS);
  } while (Math.hypot(x, z, Math.max(0, Math.abs(y) - ARM_HALF)) > ARM_RADIUS);
  return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), z];
}

export function createGalaxy(count) {
  const orbit = new Float32Array(count * 4), mark = new Float32Array(count * 3), seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const radius = 1.35 + Math.pow(Math.random(), 1.6) * 2.4;
    // two loose spiral arms
    const angle = (i % 2) * Math.PI + radius * 2.1 + (Math.random() - 0.5) * 2.4;
    orbit.set([radius, angle, (Math.random() - 0.5) * 0.16 * radius, 0.34 / Math.pow(radius, 1.2)], i * 4);
    mark.set(markPoint(), i * 3);
    seed.set([Math.random(), Math.random() < 0.42 ? 1 : 0], i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("aOrbit", new THREE.BufferAttribute(orbit, 4));
  geometry.setAttribute("aMark", new THREE.BufferAttribute(mark, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 2));

  const material = new THREE.ShaderMaterial({
    vertexShader: galaxyVertex,
    fragmentShader: galaxyFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uAssemble: { value: 0 }, uBurst: { value: 0 }, uSize: { value: 2 },
      uSpin: { value: 0 }, uAspect: { value: 1 }, uReach: { value: 0.32 }, uPointer: { value: new THREE.Vector2(9, 9) }
    }
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // the shader moves points, so the default bounds are wrong
  return points;
}

export function createStars(count) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos.set([(Math.random() - 0.5) * 60, (Math.random() - 0.5) * 34, -4 - Math.random() * 18], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xcfc4ff, size: 0.055, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending
  }));
}
