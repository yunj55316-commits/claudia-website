---
name: threejs-crazy
description: Use when building or upgrading 3D, immersive, or visually wild websites with Three.js.
---

# Three.js Crazy Websites

## Process
- Pick one theme (black hole, cyber city, liquid chrome, underwater)
- Design one hero "wow" moment first
- Build in order: scene, objects, motion, interaction, effects

## Wow Effects (pick 2 to 4)
- Particle galaxy that reacts to the mouse
- Camera flying through the scene on scroll
- Morphing blob using a noise vertex shader
- Particles that assemble into text or a logo
- Bloom glow with `UnrealBloomPass`
- Glass or chrome materials with an environment map
- Glitch or chromatic aberration on transitions

## Performance
- Cap pixel ratio: `Math.min(devicePixelRatio, 2)`
- Use `InstancedMesh` for repeated objects
- Use `BufferGeometry` for particles
- Use `renderer.setAnimationLoop`
- Create no new objects inside the loop
- Dispose of unused geometries, materials, and textures
- Lower particle counts and effects on phones

## Must Have
- Resize handling for camera, renderer, and composer
- Loading screen for heavy assets
- Fallback if WebGL is unavailable
- Reduced-motion mode

## Done Checklist
- No console errors
- Smooth scrolling and interaction
- Text readable over the 3D background
- Works on mobile and desktop

## Starter Prompt
> "Use the threejs-crazy skill. Build a black hole portfolio site: 20,000 swirling particles, bloom glow, camera diving in as I scroll, and project cards floating out of the void."
