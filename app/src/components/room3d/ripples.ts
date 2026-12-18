// WiFi and sound as waves spreading through the room, like rings on water, drawn on one flat sheet in the air.
// Movement shakes the rings everywhere at the same time, because the boards cannot tell where it happened.

import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector2, type Vector3 } from "three";

const flat = (v: Vector3) => new Vector2(v.x, v.z);

export function makeRipples(a: Vector3, r: Vector3, sensor: Vector3, sensorTo: Vector3, width: number, depth: number, height: number) {
  const source = (at: Vector3) => ({ at: flat(at), color: new Color(), phase: 0, shake: 0, alpha: 0 });
  const A = source(a);
  const R = source(r);
  const door = { at: flat(sensor), dir: flat(sensorTo).sub(flat(sensor)).normalize(), color: new Color(), phase: 0, alpha: 0 };
  const struct = (s: object) => ({ value: s });
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { A: struct(A), R: struct(R), door: struct(door), time: { value: 0 }, k: { value: 9 / Math.max(width, depth, 8) } }, // k: wider rings in a bigger room
    vertexShader: /* glsl */ `
varying vec2 at;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  at = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: /* glsl */ `
struct Source { vec2 at; vec3 color; float phase, shake, alpha; };
struct Door { vec2 at, dir; vec3 color; float phase, alpha; };
uniform Source A, R;
uniform Door door;
uniform float time, k;
varying vec2 at;

float ring(float x, float sharp) { return pow(0.5 + 0.5 * cos(x), sharp); }

float rings(Source s, float seed) {
  vec2 d = at - s.at;
  float far = length(d);
  float angle = atan(d.y, d.x);
  // whole numbers of bumps around the circle, so the ring always closes
  float bumps = sin(angle * 9.0 + time * 5.0 + seed) + 0.8 * sin(angle * 16.0 - time * 7.0 + far * 2.0)
              + 0.6 * sin(angle * 25.0 + time * 9.0 - far * 3.0);
  float moved = far + bumps * s.shake * 0.11 * smoothstep(0.2, 1.6, far);
  float fade = smoothstep(0.15, 0.5, far) * exp(-far * k * 0.13);
  return ring(moved * k * 8.5 - s.phase, 9.0) * fade * s.alpha;
}

void main() {
  float a = rings(A, 0.0);
  float r = rings(R, 2.0);
  vec2 d = at - door.at;
  float along = dot(d, door.dir);
  float side = abs(d.x * door.dir.y - d.y * door.dir.x);
  float cone = step(0.0, along) * (1.0 - smoothstep(0.75, 1.0, side / (0.1 + along * 0.15)));
  float s = cone * (0.16 + ring(length(d) * k * 12.0 - door.phase, 5.0)) * door.alpha;
  float sum = a + r + s;
  vec3 color = (A.color * a + R.color * r + door.color * s) / max(sum, 0.001);
  color = color * 1.5 + 0.35 * smoothstep(0.45, 1.1, sum); // the middle of each ring shines
  gl_FragColor = vec4(color, min(sum * 1.15, 0.95));
  #include <colorspace_fragment>
}`,
  });
  const mesh = new Mesh(new PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = height;
  mesh.renderOrder = 2;
  return { mesh, A, R, door, time: material.uniforms.time };
}
