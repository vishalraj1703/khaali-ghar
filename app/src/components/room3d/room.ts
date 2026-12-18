// Builds the little room: floor, walls, door, bed, desk, shelf and the three devices.
// Arranged like the room where we tested, seen from the door: window wall at the back, bed on the right,
// desk in the left corner. x: left to right, z: window to door.

import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const HALF = 4.5; // the room is 9 x 9
const WALL = 3.5;
const DOOR = { from: -3.75, to: -1.35, height: 2.9 };

// Where the signals start and end.
export const SPOT = {
  A: new Vector3(-0.5, 1.7, -2.75),
  B: new Vector3(0.75, 1.96, 2.62),
  R: new Vector3(-3.95, 1.79, -3.5),
  beamEnd: new Vector3(-HALF, 1.4, 3.2), // looks past the doorway to the wall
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
    c.fillStyle = "#3a3733";
    c.fillRect(0, 0, 1024, 1024);
    const n = 9;
    const size = 1024 / n;
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++) {
        const shade = 112 + ((x * 7 + y * 13 + x * y * 3) % 5) * 2.5 + ((x + y) % 2) * 5;
        c.fillStyle = `rgb(${shade + 4}, ${shade}, ${shade - 6})`;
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
  fan: Group;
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

  // ---- walls: window wall and right wall, painted orange with a dark red top; only kerbs on the side we look from ----
  const edge = new MeshBasicMaterial();
  const orange = std("#b4571f", 0.95);
  const red = std("#6e2026", 0.95);
  const kerb = std("#55585e", 0.95);
  const wall = (x: number, z: number, w: number, d: number, h: number) => {
    if (h < 1) add(box(w, h, d), kerb, x, h / 2, z);
    else {
      add(box(w, 2.55, d), orange, x, 1.275, z);
      add(box(w, h - 2.55, d), red, x, (h + 2.55) / 2, z);
    }
    add(box(Math.max(0.06, w - 0.14), 0.05, Math.max(0.06, d - 0.14)), edge, x, h + 0.02, z);
  };
  const out = HALF + 0.1;
  wall(out, 0, 0.2, 9.4, WALL);
  wall(0, -out, 9, 0.2, WALL);
  wall(-out, 0, 0.2, 9.4, 0.22);
  wall((-HALF + DOOR.from) / 2, out, DOOR.from + HALF, 0.2, 0.22);
  wall((DOOR.to + HALF) / 2, out, HALF - DOOR.to, 0.2, 0.22);

  const fade = paint(4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(1, "#1a1a1a");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 64);
  });
  const wash = new MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  add(new PlaneGeometry(9, WALL), wash, HALF - 0.012, WALL / 2, 0).rotation.y = -Math.PI / 2;
  add(new PlaneGeometry(9, WALL), wash, 0, WALL / 2, -HALF + 0.012);

  // ---- door, hinged on its left side, opening into the room ----
  const frame = std("#6b4423");
  const doorWidth = DOOR.to - DOOR.from;
  for (const x of [DOOR.from, DOOR.to]) add(box(0.13, DOOR.height, 0.28), frame, x, DOOR.height / 2, out);
  add(box(doorWidth + 0.13, 0.13, 0.28), frame, (DOOR.from + DOOR.to) / 2, DOOR.height, out);
  const door = new Group();
  door.position.set(DOOR.from + 0.07, 0, HALF + 0.05);
  const leafX = doorWidth / 2 - 0.07;
  add(box(doorWidth - 0.16, DOOR.height - 0.12, 0.09), std("#b58a24"), leafX, DOOR.height / 2 - 0.04, 0, door);
  const panel = std("#a47b1d");
  for (const y of [0.72, 1.85]) add(box(doorWidth - 0.75, 0.85, 0.12), panel, leafX, y, 0, door);
  add(new CylinderGeometry(0.06, 0.06, 0.26, 12), std("#d9c48f", 0.35), doorWidth - 0.4, 1.28, 0, door).rotation.x = Math.PI / 2;
  group.add(door);

  // ---- bed: carved headboard at the window, lower foot end near the door ----
  const bedX = 2.4;
  const timber = new MeshStandardMaterial({ map: wood("#8a4a20", "#4b2410"), roughness: 0.6 });
  const inlay = new MeshStandardMaterial({ map: wood("#a05c2a", "#5a3014"), roughness: 0.6 });
  add(soft(3.9, 0.5, 6.8), timber, bedX, 0.45, -0.85);
  for (const x of [-1.9, 1.9]) add(soft(0.22, 2.35, 0.24), timber, bedX + x, 1.17, -4.22);
  add(soft(4, 0.2, 0.26), timber, bedX, 2.3, -4.22);
  add(soft(3.7, 0.16, 0.2, 0.05), timber, bedX, 1.72, -4.22);
  for (let i = 0; i < 4; i++)
    for (const tilt of [-1, 1]) add(box(0.98, 0.07, 0.07), inlay, bedX - 1.36 + i * 0.91, 2, -4.22).rotation.z = tilt * 0.5;
  add(soft(3.7, 1.1, 0.14, 0.05), timber, bedX, 1.15, -4.24);
  for (const x of [-0.9, 0.9]) add(soft(1.5, 0.62, 0.08, 0.04), inlay, bedX + x, 1.32, -4.14);
  add(soft(3.95, 1.5, 0.24), timber, bedX, 0.92, 2.62);
  add(soft(3.7, 0.5, 6.6, 0.16), std("#cbbfa6", 1), bedX, 0.86, -0.8);
  const cloth = paint(128, 128, (c) => {
    c.fillStyle = "#b3985a";
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#5d4a22";
    c.lineWidth = 3;
    for (let x = 0; x < 4; x++)
      for (let y = 0; y < 4; y++)
        for (const r of [6, 12]) {
          c.beginPath();
          c.moveTo(x * 32 + 16, y * 32 + 16 - r);
          c.lineTo(x * 32 + 16 + r, y * 32 + 16);
          c.lineTo(x * 32 + 16, y * 32 + 16 + r);
          c.lineTo(x * 32 + 16 - r, y * 32 + 16);
          c.closePath();
          c.stroke();
        }
  });
  add(soft(1.7, 0.36, 1, 0.16), new MeshStandardMaterial({ map: cloth, roughness: 1 }), bedX - 0.75, 1.22, -3.35);
  add(soft(1.5, 0.34, 0.95, 0.16), std("#e4ddcc", 1), bedX + 0.95, 1.21, -3.3);
  add(soft(1.5, 0.2, 4.6, 0.1), std("#54565c", 1), bedX + 1.12, 1.12, -0.2).rotation.y = 0.06;
  add(soft(0.5, 0.21, 4.4, 0.1), std("#a98a2f", 1), bedX + 0.55, 1.12, -0.2).rotation.y = 0.06;

  // ---- window wall: curtain, air conditioner, clock ----
  add(box(1.75, 2.35, 0.06), std("#23180f"), -0.7, 2.2, -4.46);
  add(box(2, 0.1, 0.12), timber, -0.7, 3.4, -4.4);
  for (let i = 0; i < 11; i++)
    add(new CylinderGeometry(0.1, 0.12, 2.3, 8), std(i % 4 === 2 ? "#a58e5f" : "#1c5a9c", 0.55), -1.48 + i * 0.156, 2.18, -4.36 + (i % 2) * 0.05);
  add(soft(2.3, 0.62, 0.42, 0.12), std("#dfe3e6", 0.5), -3.1, 3.02, -4.28);
  add(box(1.9, 0.07, 0.04), std("#4a4f55"), -3.1, 2.78, -4.06);
  add(new CylinderGeometry(0.34, 0.34, 0.06, 28), std("#19766f"), 1.15, 3, -4.44).rotation.x = Math.PI / 2;
  add(new CylinderGeometry(0.24, 0.24, 0.08, 28), std("#e9e6dc"), 1.15, 3, -4.43).rotation.x = Math.PI / 2;
  add(box(0.025, 0.16, 0.02), std("#222"), 1.15, 3.06, -4.38);
  add(box(0.13, 0.025, 0.02), std("#222"), 1.2, 3, -4.38);

  // ---- desk with monitor and keyboard, chair, computer ----
  const white = std("#cfcabd", 0.6);
  const black = std("#1d1f23", 0.5);
  add(soft(4.2, 0.12, 1.9, 0.05), white, -2.3, 1.34, -3.45);
  for (const x of [-4.2, -0.4]) for (const z of [-4.2, -2.7]) add(box(0.12, 1.3, 0.12), white, x, 0.65, z);
  add(soft(2, 1.12, 0.09, 0.03), black, -2.15, 2.22, -3.95);
  add(box(1.88, 1, 0.02), std("#0c1420", 0.2), -2.15, 2.23, -3.89);
  add(box(0.14, 0.4, 0.1), black, -2.15, 1.6, -4);
  add(soft(0.7, 0.05, 0.4, 0.02), black, -2.15, 1.42, -3.95);
  add(soft(2.1, 0.03, 0.85, 0.01), std("#1b2f63", 1), -1.95, 1.42, -3);
  add(soft(1.25, 0.07, 0.4, 0.02), black, -2.2, 1.46, -3.1);
  for (const x of [-3.3, -0.85]) add(soft(0.3, 0.55, 0.34, 0.04), black, x, 1.68, -4);
  add(soft(0.6, 1.05, 1.1, 0.05), black, -3.4, 0.56, -3.5);
  const chair = new Group();
  chair.position.set(-2.75, 0, -1.75);
  chair.rotation.y = 0.45;
  add(soft(1.05, 0.2, 1, 0.09), black, 0, 0.92, 0, chair);
  add(soft(1, 1.15, 0.16, 0.08), black, 0, 1.62, 0.52, chair);
  add(new CylinderGeometry(0.06, 0.06, 0.7, 10), black, 0, 0.5, 0, chair);
  for (let i = 0; i < 5; i++) {
    const foot = add(box(0.62, 0.07, 0.1), black, 0, 0.14, 0, chair);
    foot.rotation.y = (i * Math.PI * 2) / 5;
    foot.translateX(0.3);
  }
  group.add(chair);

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

  // ---- ceiling fan, a little see-through because we look at the room from above ----
  const fan = new Group();
  fan.position.set(-0.4, 3.7, 0.2);
  const fanWood = new MeshStandardMaterial({ color: "#5b3216", roughness: 0.45, transparent: true, opacity: 0.88 });
  const fanParts = [
    add(new CylinderGeometry(0.2, 0.24, 0.18, 24), fanWood, 0, 0, 0, fan),
    add(new CylinderGeometry(0.035, 0.035, 0.6, 10), fanWood, 0, 0.38, 0, fan),
  ];
  for (let i = 0; i < 3; i++) {
    const blade = add(soft(1.3, 0.04, 0.32, 0.015), fanWood, 0, 0, 0, fan);
    blade.rotation.y = (i * Math.PI * 2) / 3;
    blade.translateX(0.86);
    fanParts.push(blade);
  }
  for (const part of fanParts) {
    part.castShadow = false;
    part.renderOrder = 3; // in front of the waves
  }
  group.add(fan);

  return { group, door, fan, edge, wash, floor, device };
}
