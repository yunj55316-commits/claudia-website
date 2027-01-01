/* GLSL for the black hole: noise, nebula backdrop, particles, molten core and the glitch pass. */
export const noise = /* glsl */`
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ return noise(p) * 0.57 + noise(p * 2.03) * 0.29 + noise(p * 4.01) * 0.14; }
`;

export const nebulaVertex = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }
`;

export const nebulaFragment = /* glsl */`
uniform float uTime; uniform float uAspect;
varying vec2 vUv;
${noise}
void main(){
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float a = fbm(vec3(p * 2.2, uTime * 0.025));
  float b = fbm(vec3(p * 3.4 + 7.0, uTime * 0.018));
  vec3 col = vec3(0.0021, 0.0015, 0.0052);
  col += vec3(0.060, 0.014, 0.050) * smoothstep(0.45, 0.85, a);
  col += vec3(0.012, 0.017, 0.062) * smoothstep(0.48, 0.88, b);
  col *= mix(0.45, 1.0, smoothstep(0.0, 0.6, vUv.y));
  gl_FragColor = vec4(col, 1.0);
}
`;

export const galaxyVertex = /* glsl */`
attribute vec4 aOrbit;   // radius, angle, height, speed
attribute vec3 aMark;    // place inside the Claudia mark
attribute vec2 aSeed;    // random, 1 if part of the mark
uniform float uTime, uAssemble, uBurst, uSize, uSpin, uAspect, uReach;
uniform vec2 uPointer;
varying vec3 vColor;
varying float vAlpha;

void main(){
  float rnd = aSeed.x, isMark = aSeed.y;
  float ang = aOrbit.y + uTime * aOrbit.w;
  float r = aOrbit.x * (1.0 + uBurst * rnd * 0.6);
  vec3 disk = vec3(cos(ang) * r, aOrbit.z, sin(ang) * r);
  // tip the accretion disk toward the viewer, with a slight roll
  float t = 0.30, roll = -0.10;
  disk.yz = mat2(cos(t), sin(t), -sin(t), cos(t)) * disk.yz;
  disk.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * disk.xy;

  vec3 mark = aMark;
  mark.xy = mat2(cos(uSpin), sin(uSpin), -sin(uSpin), cos(uSpin)) * mark.xy;
  mark += 0.018 * vec3(sin(uTime * 2.0 + rnd * 40.0), cos(uTime * 1.7 + rnd * 70.0), sin(uTime * 1.3 + rnd * 90.0));

  // each particle arrives at its own moment
  float k = isMark * smoothstep(rnd * 0.55, rnd * 0.55 + 0.45, uAssemble);
  vec3 pos = mix(disk, mark, k);
  vec3 away = normalize(vec3(cos(rnd * 91.0), sin(rnd * 57.0), cos(rnd * 33.0)) + aMark);
  pos += away * uBurst * isMark * (0.6 + rnd * 2.4);
  pos.xy += vec2(cos(rnd * 60.0), sin(rnd * 60.0)) * sin(k * 3.14159) * 0.7;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  // the pointer is a little gravity well: particles swirl and part around it
  vec2 d = (gl_Position.xy / gl_Position.w - uPointer) * vec2(uAspect, 1.0);
  float pull = smoothstep(uReach, 0.0, length(d));
  vec2 push = (d * 0.75 + vec2(-d.y, d.x) * 1.3) * pull;
  gl_Position.xy += push / vec2(uAspect, 1.0) * gl_Position.w;

  float heat = smoothstep(3.1, 1.35, aOrbit.x);
  vec3 outer = mix(vec3(0.24, 0.16, 0.85), vec3(0.85, 0.16, 0.48), smoothstep(3.6, 2.0, aOrbit.x));
  vec3 inner = mix(outer, vec3(1.0, 0.50, 0.22), heat);
  vec3 markColor = mix(vec3(1.0, 0.22, 0.08), vec3(1.0, 0.55, 0.32), rnd);
  vColor = mix(inner, markColor, k) + pull * 0.5;
  vAlpha = mix(0.20 + 0.24 * heat, 0.40, k) * (0.6 + 0.4 * sin(uTime * 3.0 + rnd * 100.0));
  gl_PointSize = uSize * (0.5 + rnd * rnd * 1.4 + pull) * (16.0 / -mv.z);
}
`;

export const galaxyFragment = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

export const coreVertex = /* glsl */`
uniform float uTime, uEnergy;
varying vec3 vNormal, vView, vPos;
${noise}
vec3 bend(vec3 p){
  float n = fbm(normalize(p) * 2.2 + uTime * 0.55);
  return p * (1.0 + (n - 0.5) * (0.55 + uEnergy * 0.9));
}
void main(){
  vec3 n = normalize(position);
  vec3 t = normalize(cross(n, abs(n.y) > 0.9 ? vec3(1,0,0) : vec3(0,1,0)));
  vec3 b = cross(n, t);
  float e = 0.012;
  vec3 p = bend(position);
  vec3 bent = normalize(cross(bend(position + t * e) - p, bend(position + b * e) - p));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vNormal = normalize(normalMatrix * bent);
  vView = -mv.xyz;
  vPos = p;
  gl_Position = projectionMatrix * mv;
}
`;

export const coreFragment = /* glsl */`
uniform float uTime, uEnergy;
varying vec3 vNormal, vView, vPos;
${noise}
void main(){
  float f = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 1.7);
  vec3 rim = mix(vec3(1.0, 0.22, 0.07), vec3(0.75, 0.16, 0.75), 0.5 + 0.5 * sin(vPos.y * 9.0 + uTime));
  float veins = smoothstep(0.58, 0.8, fbm(vPos * 7.0 - uTime * 0.4));
  vec3 col = vec3(0.012, 0.002, 0.01) + rim * f * (1.5 + uEnergy) + vec3(1.0, 0.35, 0.12) * veins * 0.35;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const glitchShader = {
  uniforms: { tDiffuse: { value: null }, uAmount: { value: 0 }, uTime: { value: 0 } },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uAmount, uTime;
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      float band = floor(uv.y * 22.0);
      float jolt = step(0.72, fract(sin(band * 12.9898 + floor(uTime * 18.0)) * 43758.5453));
      uv.x += jolt * uAmount * 0.045;
      vec2 off = (uv - 0.5) * (0.0007 + uAmount * 0.035);
      gl_FragColor = vec4(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b, 1.0);
    }
  `
};
