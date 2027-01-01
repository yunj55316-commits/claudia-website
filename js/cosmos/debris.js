/* Chrome shards caught in orbit: one InstancedMesh, lit by a generated environment map. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function createDebris(renderer, scene, count) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envMap = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();

  const mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.14, envMap, envMapIntensity: 0.9, flatShading: true }),
    count
  );
  const tints = [0xff8a5c, 0xe86aa6, 0x9c86ff, 0xd9d4ff];
  const color = new THREE.Color();
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push({
      radius: 1.7 + Math.random() * 2.4, angle: Math.random() * Math.PI * 2, height: (Math.random() - 0.5) * 0.7,
      size: 0.018 + Math.pow(Math.random(), 3) * 0.1, spin: 0.4 + Math.random() * 1.4
    });
    mesh.setColorAt(i, color.setHex(tints[i % tints.length]));
  }
  mesh.frustumCulled = false;

  const orbit = new THREE.Group();
  orbit.rotation.set(0.30, 0, -0.10); // same tilt as the particle disk
  orbit.add(mesh);
  const dummy = new THREE.Object3D();

  function update(t, burst) {
    for (let i = 0; i < count; i++) {
      const d = items[i], a = d.angle + t * 0.3 / d.radius, r = d.radius * (1 + burst * 0.5);
      dummy.position.set(Math.cos(a) * r, d.height, Math.sin(a) * r);
      dummy.rotation.set(t * d.spin + i, t * d.spin * 0.7, 0);
      dummy.scale.set(d.size, d.size * 1.7, d.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { group: orbit, update, dispose: () => envMap.dispose() };
}
