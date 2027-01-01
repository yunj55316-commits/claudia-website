/* Post-processing: bloom glow, then chromatic aberration with a glitch on bursts. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { glitchShader } from "./shaders.js";

export function createEffects(renderer, scene, camera, small) {
  const composer = new EffectComposer(renderer);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), small ? 0.55 : 0.7, 0.45, 0.22);
  const glitch = new ShaderPass(glitchShader);
  const passes = [new RenderPass(scene, camera), bloom, glitch, new OutputPass()];
  passes.forEach((p) => composer.addPass(p));

  return {
    glitch: glitch.uniforms,
    setSize(w, h, ratio) { composer.setPixelRatio(ratio); composer.setSize(w, h); },
    render() { composer.render(); },
    dispose() { passes.forEach((p) => p.dispose()); composer.dispose(); }
  };
}
