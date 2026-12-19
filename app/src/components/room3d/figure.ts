// A walking figure made of light. It is a drawing: we know that something moves, not where, who or what it is.
// Only its way in and out through the door follows a real sensor (the doorway was crossed). Like the board itself:
// a crossing after a quiet room means somebody came in, a crossing after movement inside means somebody went out.
// The same when a doorway that stayed blocked (the door was open) is clear again: in our tests that was the door closing.

import { CapsuleGeometry, Color, Group, Mesh, ShaderMaterial, SphereGeometry } from "three";
import type { Route } from "./route";

const SPEED = 1.15; // along the floor, per second
const HURRY = 3.4; // real walking speed on the way out, because the real person is at the door already
const INSIDE = 8; // seconds inside before a crossing counts as going out
const BACK = 8; // still movement this long after it left: then somebody is in there after all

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
  step(dt: number, visible: boolean, atDoor: boolean, still: boolean): boolean; // true while it walks out: keep the door open
}

// `unit`: how much of the 3D world one metre is.
export function makeFigure(route: Route, unit: number): Figure {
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

  group.visible = false;
  let alpha = 0;
  let walked = 0;
  let wasDoor = false;
  let mode: "in" | "leaving" | "gone" = "in";
  let since = 0; // seconds in this mode
  let todo: [number, number][] = []; // the corners still to walk to, in metres
  let goal: [number, number] = [0, 0]; // runs ahead along the path; the body follows it softly
  const here = { x: 0, z: 0 };
  const jump = (p: [number, number]) => {
    goal = p;
    [here.x, here.z] = p;
  };

  return {
    group,
    step(dt, moving, atDoor, still) {
      const crossed = atDoor && !wasDoor;
      const cleared = !atDoor && wasDoor;
      since = mode === "in" && !group.visible ? 0 : since + dt;
      if (mode === "in" && (crossed || cleared) && !still && since > INSIDE) {
        [mode, since] = ["leaving", 0];
        todo = route.out(goal);
      } else if (mode === "leaving" && !todo.length && Math.hypot(goal[0] - here.x, goal[1] - here.z) < 0.15) [mode, since] = ["gone", 0];
      else if (mode === "gone" && (crossed || !moving || since > BACK) && alpha < 0.15) [mode, since] = ["in", 0];
      const visible = mode === "leaving" || (mode === "in" && moving);
      if (visible && alpha < 0.15 && (crossed || !group.visible)) {
        todo = atDoor && !still ? route.entry.slice(1) : []; // the doorway was crossed: come in through the door
        jump(atDoor && !still ? route.entry[0] : route.some());
      }
      wasDoor = atDoor;
      alpha += ((visible ? 1 : 0) - alpha) * (1 - Math.exp(-dt * 3));
      group.visible = alpha > 0.01;
      if (!group.visible) return false;

      if (!still) {
        if (!todo.length && mode === "in") todo = route.next(goal);
        let left = (dt * SPEED * (mode === "leaving" ? HURRY : 1)) / unit;
        while (left > 0 && todo.length) {
          const [dx, dz] = [todo[0][0] - goal[0], todo[0][1] - goal[1]];
          const long = Math.hypot(dx, dz);
          const part = long > left ? left / long : 1;
          goal = [goal[0] + dx * part, goal[1] + dz * part];
          if (part < 1) break;
          todo.shift();
          left -= long;
        }
        const [ax, az] = [goal[0] - here.x, goal[1] - here.z];
        const soft = 1 - Math.exp(-dt * 3.5);
        here.x += ax * soft;
        here.z += az * soft;
        walked += Math.hypot(ax, az) * soft * unit;
        if (Math.hypot(ax, az) > 0.02) {
          const turn = Math.atan2(ax, az) - group.rotation.y;
          group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 7));
        }
      }
      const bob = walked * 3.9;
      group.position.set(here.x * unit, Math.abs(Math.cos(bob)) * 0.04, here.z * unit);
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
      return mode === "leaving";
    },
  };
}
