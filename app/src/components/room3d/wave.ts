// A line of light between two points: the WiFi links (waving) and the doorway beam (straight).
// The waves are the same all along the line. They show that a link is disturbed, not where.

import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3 } from "three";

const vertexShader = /* glsl */ `
attribute vec3 band; // along 0..1, across -1..1, strand number
uniform vec3 from, to;
uniform float phase, amp, rough, width;
varying vec2 vBand;

vec3 at(float t) {
  float k = band.z * 2.1;
  float ends = smoothstep(0.0, 0.16, t) * (1.0 - smoothstep(0.84, 1.0, t));
  float up = sin(t * 17.0 - phase * 2.0 + k);
  float side = cos(t * 13.0 - phase * 1.7 + k * 1.3);
  up += rough * (0.8 * sin(t * 41.0 - phase * 3.1 + k * 2.0) + 0.5 * sin(t * 73.0 + phase * 2.3 + k));
  side += rough * 0.7 * sin(t * 35.0 - phase * 2.7 + k);
  vec3 across = normalize(cross(to - from, vec3(0.0, 1.0, 0.0)));
  return mix(from, to, t) + (vec3(0.0, up, 0.0) + across * side * 0.6) * amp * ends;
}

void main() {
  vBand = band.xy;
  vec3 p = at(band.x);
  vec3 dir = normalize(at(band.x + 0.004) - at(band.x - 0.004));
  vec3 facing = normalize(cross(dir, cameraPosition - p));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + facing * band.y * width, 1.0);
}`;

const fragmentShader = /* glsl */ `
uniform vec3 color;
uniform float phase, rough, alpha, dash, pulses;
varying vec2 vBand;

void main() {
  float s = vBand.y * vBand.y;
  float core = exp(-s * 26.0);
  float halo = exp(-s * 4.0) * (1.0 - s) * 0.32;
  float run = fract(vBand.x * 2.5 - phase * 0.32);
  float pulse = pulses * smoothstep(0.55, 0.92, run) * (1.0 - smoothstep(0.92, 1.0, run));
  float lit = (core + halo) * (0.5 + 1.1 * pulse);
  float dashed = core * step(0.45, fract(vBand.x * 13.0));
  vec3 c = mix(color, vec3(1.0), core * pulse * 0.55 * (1.0 - dash) * (1.0 - 0.75 * rough));
  gl_FragColor = vec4(c, mix(lit, dashed, dash) * alpha);
  #include <colorspace_fragment>
}`;

export interface Wave {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  color: Color;
  set(name: "phase" | "amp" | "rough" | "width" | "alpha" | "dash", value: number): void;
}

export function makeWave(from: Vector3, to: Vector3, strands: number, pulses: number): Wave {
  const steps = strands > 1 ? 150 : 24;
  const band: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < strands; k++)
    for (let i = 0; i <= steps; i++) {
      const n = band.length / 3;
      band.push(i / steps, -1, k, i / steps, 1, k);
      if (i < steps) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("band", new BufferAttribute(new Float32Array(band), 3));
  // three.js wants a position to exist; the shader works the real one out
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(band.length), 3));
  geometry.setIndex(index);

  const color = new Color();
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      from: { value: from }, to: { value: to }, color: { value: color }, pulses: { value: pulses },
      phase: { value: 0 }, amp: { value: 0 }, rough: { value: 0 }, width: { value: 0.12 }, alpha: { value: 1 }, dash: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    color,
    set(name, value) {
      material.uniforms[name].value = value;
    },
  };
}
