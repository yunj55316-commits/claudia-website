/* The molten heart of the black hole: a noise-displaced blob with a bright rim and a photon ring. */
import * as THREE from "three";
import { coreVertex, coreFragment } from "./shaders.js";

export function createCore(detail) {
  const uniforms = { uTime: { value: 0 }, uEnergy: { value: 0 } };
  const group = new THREE.Group();
  const blob = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.4, detail),
    new THREE.ShaderMaterial({ vertexShader: coreVertex, fragmentShader: coreFragment, uniforms })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.006, 8, 160),
    new THREE.MeshBasicMaterial({ color: 0xff9a62, transparent: true, opacity: 0.7 })
  );
  group.add(blob, ring);
  return { group, ring, uniforms };
}
