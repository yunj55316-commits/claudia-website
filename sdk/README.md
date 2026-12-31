# Claudia 3D SDK v1.1

One ES module that wraps Three.js 0.188 for cinematic websites, product
viewers, portfolios and small 3D scenes. It loads Three.js from a CDN
(unpkg, then jsdelivr) on first use. No build step.

## Load it

```html
<div id="scene"></div>
<style>#scene{position:fixed;inset:0}</style>
<script type="module">
  import { createScene } from "http://127.0.0.1:8083/sdk/claudia-3d.js";

  const scene = await createScene({
    container: "#scene",
    background: ["#080d1f", "#02030a"],
    fog: { color: "#05070f", near: 10, far: 30 },
    camera: { fov: 44, position: [0, 2.4, 10.5], target: [0, 0.4, 0] },
    orbit: { autoRotate: true, speed: 0.12, minDistance: 6, maxDistance: 22 },
  });

  scene.floor({ y: -1.9, size: 40, grid: true });
  const knot = scene.knot({ radius: 1.15, tube: 0.34, color: "#ff8a50", position: [0, 0.45, 0] });
  scene.float(knot); scene.spin(knot, { y: 0.25 });

  const planet = scene.sphere({ radius: 0.22, color: "#a9c1ff", position: [3.2, 0.45, 0] });
  scene.orbit(planet, { radius: 3.2, speed: 0.4 });

  scene.particles({ count: 2600, shape: "spiral", radius: 16, arms: 3, color: "#9db4ff" });
  scene.text({ text: "CLAUDIA", size: 0.62, glow: "#ff8a50", position: [0, 3.05, 0] });

  scene.pick((hits) => { if (hits[0]) console.log("clicked", hits[0].object); });
</script>
```

## Options for `createScene(options)`

| option | default | notes |
|--------|---------|-------|
| `container` | `"#scene"` | CSS selector or element. |
| `background` | `["#070b1a","#02030a"]` | Gradient array or one color. |
| `fog` | none | `{color, near, far}`. |
| `camera` | `{fov:45, position:[0,1.4,8.5], target:[0,0,0]}` | Perspective camera. |
| `orbit` | `{autoRotate:true, speed:0.22, zoom:true, rotate:true, minDistance:3, maxDistance:26, minPolar:0.3, maxPolar:2.84}` | Drag / touch / zoom controls. `speed` is radians per second. |
| `lights` | on | Pass `false` to add your own lights. |
| `exposure` | `1.05` | Tone-mapping exposure. |

Reduced motion: `autoRotate` turns off when the user prefers reduced motion.

## Shape helpers

All shape helpers take `{ color, emissive, emissiveIntensity, metalness,
roughness, position: [x,y,z], rotation: [x,y,z], scale, opacity, wireframe,
flatShading }` and add the mesh to the scene. They return the mesh.

| method | what it makes |
|--------|---------------|
| `scene.sphere({radius, ...})` | Smooth sphere. |
| `scene.icosa({radius, detail, ...})` | Faceted crystal / low-poly ball. |
| `scene.torus({radius, tube, ...})` | Torus. |
| `scene.knot({radius, tube, ...})` | Torus knot. |
| `scene.box({size:[x,y,z], ...})` | Box. |
| `scene.cylinder({radiusTop, radiusBottom, height, ...})` | Cylinder. |
| `scene.cone({radius, height, ...})` | Cone. |
| `scene.ring({inner, outer, ...})` | Flat ring. |
| `scene.tube({points:[[x,y,z],...], tube, closed, ...})` | Tube along a smooth curve. |
| `scene.floor({size, y, color, metalness, roughness, grid:true, gridColor, gridOpacity, divisions})` | Reflective floor plane with an optional grid. |
| `scene.grid({size, divisions, color, opacity, position})` | Grid helper alone. |
| `scene.text({text, size, color, glow, opacity, position, font, weight, pixelSize})` | Camera-facing 3D text label (sprite). |
| `scene.glow({color, size, opacity, position})` | Additive glow sprite (halo). |
| `scene.light({type:"point"|"spot"|"dir"|"ambient"|"hemi", color, intensity, position, target, angle, penumbra})` | Extra light. Add after `lights:false` for full control. |

## Particles and effects

| method | what it does |
|--------|--------------|
| `scene.particles({count, color, size, radius, opacity, shape:"sphere"|"ring"|"disc"|"spiral", speed, position, thickness})` | Drifting particle cloud. `spiral` also takes `arms`, `twist`, `scatter` for a galaxy. |
| `scene.stars(opts)` | Alias of `particles` with cool colors and a big radius. |
| `scene.rings({count, radius, gap, tube, color, opacity, speed, tilt, position})` | Group of thin orbiting rings. |

## Motion

| method | what it does |
|--------|--------------|
| `scene.float(obj, {amp, speed})` | Bob the object up and down. |
| `scene.spin(obj, {x, y, z})` | Rotate the object (radians per second). |
| `scene.pulse(obj, {amount, speed})` | Breathe the object's scale. |
| `scene.orbit(obj, {center, radius, speed, height, tilt, phase, spinY})` | Move the object around a center point (planets, moons, satellites). |
| `scene.pick((hits, event) => {})` | Click / tap raycast. `hits[0].object` is the mesh or sprite, `hits[0].point` is the 3D point. Drags do not count as clicks. |
| `scene.onFrame((dt, elapsed, scene) => {})` | Run code every frame. |

## Scene methods and fields

| member | what it does |
|--------|--------------|
| `scene.add(obj)` / `scene.remove(obj)` | Add your own Three.js object. |
| `scene.setBackground(bg)` | Change the background at runtime. |
| `scene.resize()` | Recompute size (also automatic). |
| `scene.pause()` / `scene.resume()` | Stop / start rendering. |
| `scene.dispose()` | Stop rendering and free GPU memory. |

Fields: `scene.three`, `scene.scene`, `scene.camera`, `scene.renderer`,
`scene.canvas`, `scene.container`, `scene.target`.

## Demos

- `/sdk/demo.html` — glowing core hero scene.
- `/sdk/showcase.html` — floor grid, spiral galaxy, orbiting planets, 3D text,
  tube trail and click picking.

Open them on the chat UI server, or click **Plugins → 3D Scene Studio / 3D
Showcase → Preview demo**.
