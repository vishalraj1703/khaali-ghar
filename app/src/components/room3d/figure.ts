// A walking figure made of light. It is a drawing: we know that something moves, not where, who or what it is.
// Only its entry through the door follows a real sensor (the doorway was crossed).

import { CapsuleGeometry, CatmullRomCurve3, Color, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";

const v = (x: number, z: number) => new Vector3(x, 0, z);
const ENTRY = new CatmullRomCurve3([v(-2.5, 5), v(-2.45, 3.6), v(-1.9, 2.3), v(-1.1, 1.2)]);
const ROUND = new CatmullRomCurve3([v(-1.1, 1.2), v(-0.75, 0), v(-1.1, -1), v(-1.9, -0.4), v(-3.1, 0.2), v(-3.2, 1.1), v(-2.2, 1.6)], true);
const SPEED = 1.15; // along the floor, per second

const material = () =>
  new ShaderMaterial({
    transparent: true,
    uniforms: { color: { value: new Color("#7fe3ff") }, alpha: { value: 0 }, time: { value: 0 } },
    vertexShader: /* glsl */ `
varying vec3 vN, vView;
varying float vY;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vY = world.y;
  vec4 p = viewMatrix * world;
  vN = normalize(normalMatrix * normal);
  vView = normalize(-p.xyz);
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 color;
uniform float alpha, time;
varying vec3 vN, vView;
varying float vY;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 1.4);
  float rings = 0.5 + 0.5 * sin(vY * 34.0 - time * 7.0); // WiFi-like rings running up the body
  vec3 c = color * (0.35 + 0.5 * rings + 1.1 * rim);
  gl_FragColor = vec4(c, alpha * (0.5 + 0.2 * rings + 0.3 * rim));
  #include <colorspace_fragment>
}`,
  });

export interface Figure {
  group: Group;
  step(dt: number, visible: boolean, atDoor: boolean, still: boolean): void;
}

export function makeFigure(): Figure {
  const group = new Group();
  const skin = material();
  const part = (r: number, length: number, parent: Group, x: number, y: number) => {
    const mesh = new Mesh(new CapsuleGeometry(r, length, 6, 14), skin);
    mesh.position.set(x, y, 0);
    parent.add(mesh);
    return mesh;
  };
  const joint = (parent: Group, x: number, y: number) => {
    const g = new Group();
    g.position.set(x, y, 0);
    parent.add(g);
    return g;
  };

  // about 2.35 high: a grown-up next to the 2.9 high door
  const body = joint(group, 0, 0);
  const chest = part(0.235, 0.46, body, 0, 1.56);
  chest.scale.set(1.12, 1, 0.72);
  const hips = part(0.19, 0.12, body, 0, 1.17);
  hips.scale.set(1.12, 1, 0.8);
  part(0.075, 0.08, body, 0, 1.96);
  const head = new Mesh(new SphereGeometry(0.185, 20, 16), skin);
  head.position.set(0, 2.17, 0.02);
  head.scale.set(0.9, 1.12, 1);
  body.add(head);
  const limb = (x: number, top: number, r: number, upper: number, lower: number) => {
    const a = joint(body, x, top);
    part(r, upper - r, a, 0, -upper / 2);
    const b = joint(a, 0, -upper);
    part(r * 0.82, lower - r, b, 0, -lower / 2);
    return { a, b };
  };
  const legs = [-0.125, 0.125].map((x) => limb(x, 1.1, 0.105, 0.54, 0.54));
  const arms = [-0.33, 0.33].map((x) => limb(x, 1.82, 0.07, 0.4, 0.4));

  let alpha = 0;
  let entering = 0; // 0..1 along ENTRY, 1 = inside
  let round = 0;
  let walked = 0;
  let wasDoor = false;
  const here = new Vector3();
  const ahead = new Vector3();

  return {
    group,
    step(dt, visible, atDoor, still) {
      if (atDoor && !wasDoor && alpha < 0.15) entering = 0; // the doorway was crossed: come in
      else if (visible && alpha < 0.02 && !atDoor) entering = 1; // movement without the door
      wasDoor = atDoor;
      alpha += ((visible ? 1 : 0) - alpha) * (1 - Math.exp(-dt * 3));
      group.visible = alpha > 0.01;
      if (!group.visible) return;

      if (still) entering = 1;
      else if (entering < 1) entering = Math.min(1, entering + (dt * SPEED) / ENTRY.getLength());
      else round = (round + (dt * SPEED) / ROUND.getLength()) % 1;
      if (!still) walked += dt * SPEED;
      if (entering < 1) {
        ENTRY.getPointAt(entering, here);
        ENTRY.getTangentAt(entering, ahead);
      } else {
        ROUND.getPointAt(round, here);
        ROUND.getTangentAt(round, ahead);
      }
      const bob = walked * 3.9;
      group.position.set(here.x, Math.abs(Math.cos(bob)) * 0.04, here.z);
      group.rotation.y = Math.atan2(ahead.x, ahead.z);
      legs.forEach((leg, i) => {
        const s = Math.sin(bob + i * Math.PI);
        leg.a.rotation.x = still ? 0 : -s * 0.5;
        leg.b.rotation.x = still ? 0 : Math.max(0, Math.cos(bob + i * Math.PI)) * 0.75;
        arms[i].a.rotation.x = still ? 0 : s * 0.45;
        arms[i].b.rotation.x = still ? -0.1 : -0.35;
        arms[i].a.rotation.z = i ? 0.07 : -0.07;
      });
      skin.uniforms.alpha.value = alpha;
      skin.uniforms.time.value += still ? 0 : dt;
    },
  };
}
