// Builds the little room: floor, walls, door, bed, desk, shelf and the three devices.
// Layout from the plan in web/template.html (400 x 400), with the headboard at the door end.

import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const HALF = 4.5; // the room is 9 x 9
const WALL = 1.9;
const DOOR = { from: -3.75, to: -1.35, height: 2.75 };

// Where the signals start and end.
export const SPOT = {
  A: new Vector3(-2.2, 1.72, -2.6),
  B: new Vector3(0.95, 2.25, 2.62),
  R: new Vector3(-4.1, 1.72, 0.4),
  beamEnd: new Vector3(-HALF, 1.5, 3.4), // looks past the doorway to the wall
  door: new Vector3(-2.55, DOOR.height + 0.15, HALF),
};

const floorOverlay = {
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  // The glow comes evenly from all four walls, so it never points at a place in the room.
  fragmentShader: /* glsl */ `
uniform vec3 color;
uniform float glow, sweep, at;
varying vec2 vUv;
void main() {
  vec2 d = min(vUv, 1.0 - vUv);
  float edge = exp(-min(d.x, d.y) * 9.0);
  float behind = abs(at - vUv.y);
  float line = exp(-behind * 110.0) + exp(-behind * 9.0) * 0.4;
  gl_FragColor = vec4(color, glow * (0.3 + 0.7 * edge) + sweep * line);
  #include <colorspace_fragment>
}`,
};

function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const tiles = () =>
  paint(1024, 1024, (c) => {
    c.fillStyle = "#1b1d20";
    c.fillRect(0, 0, 1024, 1024);
    const n = 9;
    const size = 1024 / n;
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++) {
        const shade = 50 + ((x * 7 + y * 13 + x * y * 3) % 5) * 2.5 + ((x + y) % 2) * 5;
        c.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
        c.beginPath();
        c.roundRect(x * size + 2, y * size + 2, size - 4, size - 4, 5);
        c.fill();
      }
  });

const wood = (base: string, grain: string) =>
  paint(256, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = grain;
    for (let i = 0; i < 34; i++) {
      const y = i * 7.7;
      c.globalAlpha = 0.12 + (i % 4) * 0.08;
      c.lineWidth = 1 + (i % 3);
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(80, y + 6 * Math.sin(i), 170, y - 6 * Math.cos(i * 1.7), 256, y);
      c.stroke();
    }
  });

export interface Room {
  group: Group;
  door: Group;
  edge: MeshBasicMaterial; // light strip on top of the walls
  wash: MeshBasicMaterial; // that light falling on the walls
  floor: ShaderMaterial; // that light on the floor, and the learning sweep
  device: Record<"A" | "B" | "R", { light: MeshBasicMaterial; halo: SpriteMaterial }>;
}

export function buildRoom(): Room {
  const group = new Group();
  const std = (color: string, roughness = 0.85) => new MeshStandardMaterial({ color, roughness });

  const add = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number, parent: Group = group) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    if (material instanceof MeshStandardMaterial) mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
  const soft = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, r);

  // ---- floor ----
  add(box(9.5, 0.3, 9.5), std("#232427"), 0, -0.16, 0);
  const ground = add(new PlaneGeometry(9, 9), new MeshStandardMaterial({ map: tiles(), roughness: 0.6 }), 0, 0, 0);
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  const floor = new ShaderMaterial({
    ...floorOverlay,
    uniforms: { color: { value: new Color() }, glow: { value: 0 }, sweep: { value: 0 }, at: { value: 0 } },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  add(new PlaneGeometry(9, 9), floor, 0, 0.012, 0).rotation.x = -Math.PI / 2;

  // ---- walls: two low ones at the back, two kerbs in front ----
  const wallPaint = std("#55585e", 0.95);
  const edge = new MeshBasicMaterial();
  const wall = (x: number, z: number, w: number, d: number, h: number) => {
    add(box(w, h, d), wallPaint, x, h / 2, z);
    add(box(Math.max(0.06, w - 0.14), 0.05, Math.max(0.06, d - 0.14)), edge, x, h + 0.02, z);
  };
  const out = HALF + 0.1;
  wall(-out, 0, 0.2, 9.4, WALL);
  wall((-HALF + DOOR.from) / 2, out, DOOR.from + HALF, 0.2, WALL);
  wall((DOOR.to + HALF) / 2, out, HALF - DOOR.to, 0.2, WALL);
  wall(out, 0, 0.2, 9.4, 0.22);
  wall(0, -out, 9, 0.2, 0.22);

  const fade = paint(4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(1, "#1a1a1a");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 64);
  });
  const wash = new MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  add(new PlaneGeometry(9, WALL), wash, -HALF + 0.012, WALL / 2, 0).rotation.y = Math.PI / 2;
  add(new PlaneGeometry(HALF - DOOR.to, WALL), wash, (DOOR.to + HALF) / 2, WALL / 2, HALF - 0.012);

  // ---- door, hinged on its left side, opening into the room ----
  const frame = std("#a98a66");
  const doorWidth = DOOR.to - DOOR.from;
  for (const x of [DOOR.from, DOOR.to]) add(box(0.13, DOOR.height, 0.28), frame, x, DOOR.height / 2, out);
  add(box(doorWidth + 0.13, 0.13, 0.28), frame, (DOOR.from + DOOR.to) / 2, DOOR.height, out);
  const door = new Group();
  door.position.set(DOOR.from + 0.07, 0, HALF + 0.05);
  const leafX = doorWidth / 2 - 0.07;
  add(box(doorWidth - 0.16, DOOR.height - 0.12, 0.09), std("#8a6543"), leafX, DOOR.height / 2 - 0.04, 0, door);
  const panel = std("#775535");
  for (const y of [0.72, 1.85]) add(box(doorWidth - 0.75, 0.85, 0.12), panel, leafX, y, 0, door);
  add(new CylinderGeometry(0.06, 0.06, 0.26, 12), std("#d9c48f", 0.35), doorWidth - 0.4, 1.28, 0, door).rotation.x = Math.PI / 2;
  group.add(door);

  // ---- bed, headboard at the door end ----
  const bedX = 2.3;
  const timber = new MeshStandardMaterial({ map: wood("#8b5e3a", "#4b2e18"), roughness: 0.7 });
  const inlay = new MeshStandardMaterial({ map: wood("#9d6e46", "#5a381f"), roughness: 0.7 });
  add(soft(3.8, 0.45, 6.5), timber, bedX, 0.42, -0.85);
  add(soft(3.9, 1.95, 0.24), timber, bedX, 0.98, 2.62);
  add(soft(3.3, 1.1, 0.1, 0.05), inlay, bedX, 1.2, 2.49);
  add(soft(3.6, 0.42, 6.25, 0.16), std("#c9c5bd"), bedX, 0.78, -0.8);
  add(soft(3.74, 0.46, 4.1, 0.16), std("#3d5a73", 1), bedX, 0.8, -1.95);
  add(soft(3.76, 0.5, 0.55, 0.16), std("#58788f", 1), bedX, 0.81, 0);
  for (const x of [-0.88, 0.88]) add(soft(1.5, 0.32, 0.95, 0.15), std("#eeeae2", 1), bedX + x, 1.1, 1.75);

  // ---- desk with Board A, shelf with the router ----
  const deskWood = new MeshStandardMaterial({ map: wood("#7b6248", "#3f2f20"), roughness: 0.7 });
  add(soft(3.35, 0.12, 1.8, 0.04), deskWood, -2.48, 1.34, -3.25);
  for (const x of [-4.02, -0.94]) for (const z of [-4, -2.5]) add(box(0.12, 1.3, 0.12), deskWood, x, 0.65, z);
  add(soft(0.62, 0.09, 0.85, 0.03), std("#a05a4a"), -3.5, 1.45, -3.3);
  add(soft(0.56, 0.09, 0.78, 0.03), std("#c2b48c"), -3.48, 1.54, -3.28).rotation.y = 0.2;
  add(soft(0.62, 0.09, 1.7, 0.03), timber, -4.17, 1.28, 0.4);
  for (const [i, color] of ["#6d8a7a", "#a77b4f", "#5f6f95"].entries())
    add(box(0.36, 0.46 - i * 0.04, 0.1), std(color), -4.24, 1.54 - i * 0.02, 0.96 + i * 0.12);

  // ---- the devices: two small boards, and a router with two aerials, each with a light ----
  const spark = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.3, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const lightUp = (at: Vector3) => {
    const halo = new SpriteMaterial({ map: spark, transparent: true, depthWrite: false, blending: AdditiveBlending });
    const sprite = new Sprite(halo);
    sprite.position.copy(at);
    sprite.scale.setScalar(1.3);
    group.add(sprite);
    return { light: new MeshBasicMaterial(), halo };
  };
  const device = { A: lightUp(SPOT.A), B: lightUp(SPOT.B), R: lightUp(SPOT.R) };
  const pcb = std("#14694f", 0.5);
  const tin = std("#c4c8cc", 0.35);
  for (const name of ["A", "B"] as const) {
    const { x, y, z } = SPOT[name];
    add(soft(0.6, 0.07, 0.34, 0.02), pcb, x, y - 0.25, z);
    add(box(0.26, 0.07, 0.22), tin, x - 0.1, y - 0.19, z);
    add(box(0.1, 0.09, 0.1), device[name].light, x + 0.18, y - 0.18, z);
  }
  // the distance sensor beside Board B: two round eyes looking past the doorway
  const { B, R } = SPOT;
  add(box(0.07, 0.2, 0.3), std("#2f62a8", 0.5), B.x - 0.36, B.y - 0.14, B.z);
  for (const z of [-0.075, 0.075])
    add(new CylinderGeometry(0.055, 0.055, 0.1, 14), tin, B.x - 0.42, B.y - 0.12, B.z + z).rotation.z = Math.PI / 2;

  add(soft(0.42, 0.14, 0.75, 0.04), std("#e4e6e8", 0.5), R.x - 0.02, R.y - 0.31, R.z);
  add(box(0.03, 0.04, 0.5), device.R.light, R.x + 0.2, R.y - 0.31, R.z);
  for (const s of [-0.3, 0.3]) add(new CylinderGeometry(0.025, 0.03, 0.62, 8), tin, R.x - 0.15, R.y, R.z + s).rotation.x = s * 0.5;

  return { group, door, edge, wash, floor, device };
}
