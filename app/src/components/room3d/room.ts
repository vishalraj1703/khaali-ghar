// Builds the 3D room from a layout: floor, walls, door, furniture and the three devices.

import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { inside, KINDS, only, sensorLine, WALLS, type Item, type Kind, type Layout } from "./layout";

export const UNIT = 3.4; // one metre in the 3D world
const WALL = 3.5; // the two walls at the back
const KERB = 0.22; // the two in front, cut away so that we can look inside
const DOOR = { width: 2.4, height: 2.9 };

// We look from one of the four corners: the one where the door is in front, and windows and clocks are at the back.
export function bestCorner(l: Layout) {
  const low = [[0, 3], [2, 3], [1, 2], [0, 1]]; // the walls cut away at each corner, a quarter turn apart
  const points = low.map((sides) =>
    l.items.reduce((sum, i) => sum + (!KINDS[i.kind].onWall ? 0 : i.kind === "door" ? (sides.includes(i.turn) ? 1.5 : 0) : sides.includes(i.turn) ? 0 : 1), 0),
  );
  const corner = points.indexOf(Math.max(...points));
  return { corner, low: low[corner] };
}

// How high the thing is that a device stands on, or 0 for the floor.
function standsOn(l: Layout, x: number, z: number) {
  let top = 0;
  for (const item of l.items) {
    const spot = inside(item, x, z);
    if (KINDS[item.kind].onWall || KINDS[item.kind].must || !spot.hit()) continue;
    const v = spot.v * UNIT;
    const high: Partial<Record<Kind, number>> = { bed: v > 3.2 ? 1.67 : v < -3.1 ? 2.4 : 1.11, desk: 1.4, sofa: 0.95, wardrobe: 3.2, tv: 0.86, chair: 1.02 };
    top = Math.max(top, high[item.kind] ?? 0);
  }
  return top;
}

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
  edge: MeshBasicMaterial; // light strip on top of the walls
  wash: MeshBasicMaterial; // that light falling on the walls
  floor: ShaderMaterial; // that light on the floor, and the learning sweep
  spot: Record<"A" | "B" | "R" | "door" | "eye" | "eyeEnd", Vector3>; // the devices, and where the doorway sensor looks from and to
  low: number[];
  corner: number;
  device: Record<"A" | "B" | "R", { light: MeshBasicMaterial; halo: SpriteMaterial }>;
}

export function buildRoom(l: Layout): Room {
  const W = l.w * UNIT;
  const D = l.d * UNIT;
  const { corner, low } = bestCorner(l);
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
  add(box(W + 0.5, 0.3, D + 0.5), std("#232427"), 0, -0.16, 0);
  const tile = tiles();
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.repeat.set(W / 9, D / 9);
  const ground = add(new PlaneGeometry(W, D), new MeshStandardMaterial({ map: tile, roughness: 0.6 }), 0, 0, 0);
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  const floor = new ShaderMaterial({
    ...floorOverlay,
    uniforms: { color: { value: new Color() }, glow: { value: 0 }, sweep: { value: 0 }, at: { value: 0 } },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  add(new PlaneGeometry(W, D), floor, 0, 0.012, 0).rotation.x = -Math.PI / 2;

  // Things on a wall: 0 bottom, 1 right, 2 top, 3 left. Seen from inside, z points out of the room.
  const onSide = (side: number, parent: Group = group) => {
    const g = new Group();
    g.rotation.y = (side * Math.PI) / 2;
    const out = (side % 2 ? W : D) / 2;
    g.position.set([0, out, 0, -out][side], 0, [out, 0, -out, 0][side]);
    parent.add(g);
    return g;
  };
  const along = (i: Item) => [i.x, -i.z, -i.x, i.z][i.turn] * UNIT;

  // ---- walls ----
  const edge = new MeshBasicMaterial();
  const fade = paint(4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(1, "#1a1a1a");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 64);
  });
  const wash = new MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  const colors = WALLS[l.wall] ?? WALLS.white;
  const paintMain = std(colors.main, 0.95);
  const paintTop = std(colors.top, 0.95);
  const kerb = std("#55585e", 0.95);
  const doorItem = only(l, "door");
  for (let side = 0; side < 4; side++) {
    const g = onSide(side);
    const half = (side % 2 ? D : W) / 2;
    const h = low.includes(side) ? KERB : WALL;
    const cornerPiece = side % 2 ? 0.2 : 0; // the side walls also fill the corners
    const part = (from: number, to: number, bottom: number) => {
      if (to - from < 0.02) return;
      const x = (from + to) / 2;
      if (h === KERB) add(box(to - from, h, 0.2), kerb, x, h / 2, 0.1, g);
      else {
        if (bottom < 2.55) add(box(to - from, 2.55 - bottom, 0.2), paintMain, x, (2.55 + bottom) / 2, 0.1, g);
        const from2 = Math.max(2.55, bottom);
        add(box(to - from, h - from2, 0.2), paintTop, x, (h + from2) / 2, 0.1, g);
        const washed = add(new PlaneGeometry(to - from, h - bottom), wash, x, (h + bottom) / 2, -0.012, g);
        washed.rotation.y = Math.PI;
      }
      add(box(to - from, 0.05, 0.08), edge, x, h + 0.02, 0.1, g);
    };
    if (doorItem.turn === side) {
      const x = along(doorItem);
      part(-half - cornerPiece, x - DOOR.width / 2, 0);
      part(x + DOOR.width / 2, half + cornerPiece, 0);
      if (h === WALL) part(x - DOOR.width / 2, x + DOOR.width / 2, DOOR.height);
    } else part(-half - cornerPiece, half + cornerPiece, 0);
  }

  // ---- door, hinged on one side, opening into the room ----
  const doorWall = onSide(doorItem.turn);
  const doorX = along(doorItem);
  const frame = std("#6b4423");
  for (const s of [-1, 1]) add(box(0.13, DOOR.height, 0.28), frame, doorX + (s * DOOR.width) / 2, DOOR.height / 2, 0.1, doorWall);
  add(box(DOOR.width + 0.13, 0.13, 0.28), frame, doorX, DOOR.height, 0.1, doorWall);
  const door = new Group();
  door.position.set(doorX - DOOR.width / 2 + 0.07, 0, 0.05);
  const leafX = DOOR.width / 2 - 0.07;
  add(box(DOOR.width - 0.16, DOOR.height - 0.12, 0.09), std("#b58a24"), leafX, DOOR.height / 2 - 0.04, 0, door);
  const panel = std("#a47b1d");
  for (const y of [0.72, 1.85]) add(box(DOOR.width - 0.75, 0.85, 0.12), panel, leafX, y, 0, door);
  add(new CylinderGeometry(0.06, 0.06, 0.26, 12), std("#d9c48f", 0.35), DOOR.width - 0.4, 1.28, 0, door).rotation.x = Math.PI / 2;
  doorWall.add(door);

  // ---- furniture. Every piece is built around its own middle, with its back towards -z ----
  const timber = new MeshStandardMaterial({ map: wood("#8a4a20", "#4b2410"), roughness: 0.6 });
  const inlay = new MeshStandardMaterial({ map: wood("#a05c2a", "#5a3014"), roughness: 0.6 });
  const white = std("#cfcabd", 0.6);
  const black = std("#1d1f23", 0.5);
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
  const build: Partial<Record<Kind, (g: Group) => void>> = {
    bed(g) {
      add(soft(3.9, 0.5, 6.8), timber, 0, 0.45, -0.035, g);
      for (const x of [-1.9, 1.9]) add(soft(0.22, 2.35, 0.24), timber, x, 1.17, -3.405, g);
      add(soft(4, 0.2, 0.26), timber, 0, 2.3, -3.405, g);
      add(soft(3.7, 0.16, 0.2, 0.05), timber, 0, 1.72, -3.405, g);
      for (let i = 0; i < 4; i++)
        for (const tilt of [-1, 1]) add(box(0.98, 0.07, 0.07), inlay, -1.36 + i * 0.91, 2, -3.405, g).rotation.z = tilt * 0.5;
      add(soft(3.7, 1.1, 0.14, 0.05), timber, 0, 1.15, -3.425, g);
      for (const x of [-0.9, 0.9]) add(soft(1.5, 0.62, 0.08, 0.04), inlay, x, 1.32, -3.325, g);
      add(soft(3.95, 1.5, 0.24), timber, 0, 0.92, 3.435, g);
      add(soft(3.7, 0.5, 6.6, 0.16), std("#cbbfa6", 1), 0, 0.86, 0.015, g);
      add(soft(1.7, 0.36, 1, 0.16), new MeshStandardMaterial({ map: cloth, roughness: 1 }), -0.75, 1.22, -2.535, g);
      add(soft(1.5, 0.34, 0.95, 0.16), std("#e4ddcc", 1), 0.95, 1.21, -2.485, g);
      add(soft(1.5, 0.2, 4.6, 0.1), std("#54565c", 1), 1.12, 1.12, 0.615, g).rotation.y = 0.06;
      add(soft(0.5, 0.21, 4.4, 0.1), std("#a98a2f", 1), 0.55, 1.12, 0.615, g).rotation.y = 0.06;
    },
    desk(g) {
      add(soft(4.2, 0.12, 1.9, 0.05), white, 0, 1.34, 0, g);
      for (const x of [-1.9, 1.9]) for (const z of [-0.75, 0.75]) add(box(0.12, 1.3, 0.12), white, x, 0.65, z, g);
      add(soft(2, 1.12, 0.09, 0.03), black, 0.15, 2.22, -0.5, g);
      add(box(1.88, 1, 0.02), std("#0c1420", 0.2), 0.15, 2.23, -0.44, g);
      add(box(0.14, 0.4, 0.1), black, 0.15, 1.6, -0.55, g);
      add(soft(0.7, 0.05, 0.4, 0.02), black, 0.15, 1.42, -0.5, g);
      add(soft(2.1, 0.03, 0.85, 0.01), std("#1b2f63", 1), 0.35, 1.42, 0.45, g);
      add(soft(1.25, 0.07, 0.4, 0.02), black, 0.1, 1.46, 0.35, g);
      for (const x of [-1, 1.45]) add(soft(0.3, 0.55, 0.34, 0.04), black, x, 1.68, -0.55, g);
      add(soft(0.6, 1.05, 1.1, 0.05), black, -1.1, 0.56, -0.05, g);
    },
    chair(all) {
      const g = new Group();
      g.rotation.y = 0.35; // looks used; it faces -z, like somebody at the desk
      all.add(g);
      add(soft(1.05, 0.2, 1, 0.09), black, 0, 0.92, 0, g);
      add(soft(1, 1.15, 0.16, 0.08), black, 0, 1.62, 0.52, g);
      add(new CylinderGeometry(0.06, 0.06, 0.7, 10), black, 0, 0.5, 0, g);
      for (let i = 0; i < 5; i++) {
        const foot = add(box(0.62, 0.07, 0.1), black, 0, 0.14, 0, g);
        foot.rotation.y = (i * Math.PI * 2) / 5;
        foot.translateX(0.3);
      }
    },
    sofa(g) {
      const cover = std("#4c6472", 1);
      const cushion = std("#5f7b8b", 1);
      add(soft(5.4, 0.6, 2.3, 0.14), cover, 0, 0.5, 0, g);
      add(soft(5.4, 1.5, 0.6, 0.2), cover, 0, 1.05, -0.88, g);
      for (const x of [-2.45, 2.45]) add(soft(0.55, 1.1, 2.3, 0.2), cover, x, 0.75, 0, g);
      for (const x of [-1.1, 1.1]) add(soft(2.1, 0.35, 1.7, 0.14), cushion, x, 0.85, 0.22, g);
    },
    wardrobe(g) {
      add(soft(3.4, 3.2, 1.65, 0.05), timber, 0, 1.6, 0, g);
      for (const x of [-0.82, 0.82]) add(soft(1.55, 2.85, 0.08, 0.03), inlay, x, 1.62, 0.84, g);
      for (const x of [-0.14, 0.14]) add(box(0.06, 0.5, 0.08), std("#d9c48f", 0.35), x, 1.6, 0.92, g);
    },
    tv(g) {
      add(soft(3.7, 0.8, 1.15, 0.05), timber, 0, 0.44, 0, g);
      for (const x of [-0.9, 0.9]) add(soft(1.7, 0.6, 0.06, 0.03), inlay, x, 0.44, 0.58, g);
      add(soft(3, 1.7, 0.1, 0.03), black, 0, 1.86, -0.2, g);
      add(box(2.86, 1.56, 0.02), std("#0c1420", 0.2), 0, 1.87, -0.14, g);
      add(box(0.9, 0.18, 0.4), black, 0, 0.94, -0.2, g);
    },
    // on a wall: z points into the room, the wall is at z = 0
    window(g) {
      add(box(1.75, 2.35, 0.06), std("#23180f"), 0, 2.2, 0.04, g);
      add(box(2, 0.1, 0.12), timber, 0, 3.4, 0.1, g);
      for (let i = 0; i < 11; i++)
        add(new CylinderGeometry(0.1, 0.12, 2.3, 8), std(i % 4 === 2 ? "#a58e5f" : "#1c5a9c", 0.55), -0.78 + i * 0.156, 2.18, 0.14 + (i % 2) * 0.05, g);
    },
    ac(g) {
      add(soft(2.3, 0.62, 0.42, 0.12), std("#dfe3e6", 0.5), 0, 3.02, 0.22, g);
      add(box(1.9, 0.07, 0.04), std("#4a4f55"), 0, 2.78, 0.44, g);
    },
    clock(g) {
      add(new CylinderGeometry(0.34, 0.34, 0.06, 28), std("#19766f"), 0, 3, 0.06, g).rotation.x = Math.PI / 2;
      add(new CylinderGeometry(0.24, 0.24, 0.08, 28), std("#e9e6dc"), 0, 3, 0.07, g).rotation.x = Math.PI / 2;
      add(box(0.025, 0.16, 0.02), std("#222"), 0, 3.06, 0.12, g);
      add(box(0.13, 0.025, 0.02), std("#222"), 0.05, 3, 0.12, g);
    },
  };
  for (const item of l.items) {
    const make = build[item.kind];
    if (!make) continue;
    const g = new Group();
    if (KINDS[item.kind].onWall) {
      if (low.includes(item.turn)) continue; // that wall is cut away in the picture
      g.position.x = along(item);
      g.rotation.y = Math.PI;
      onSide(item.turn).add(g);
    } else {
      g.position.set(item.x * UNIT, 0, item.z * UNIT);
      g.rotation.y = (-item.turn * Math.PI) / 2;
      group.add(g);
    }
    make(g);
  }

  // ---- the devices: two small boards, and a router with two aerials, each with a light ----
  const line = sensorLine(l);
  let onWall = -1; // the wall Board A hangs on, if it does
  const place = (kind: "A" | "B" | "R") => {
    const { x, z } = only(l, kind);
    let top = standsOn(l, x, z);
    const gap = [l.d / 2 - z, l.w / 2 - x, l.d / 2 + z, l.w / 2 + x]; // to each wall
    const side = gap.indexOf(Math.min(...gap));
    if (!top && kind === "A" && gap[side] < 0.2) {
      // Board A hangs on the wall. If that wall is cut away in the picture, a piece of it stays to show where.
      const y = 1.75;
      if (low.includes(side)) {
        const piece = new Group();
        piece.rotation.y = (side * Math.PI) / 2;
        piece.position.set(side === 1 ? W / 2 : side === 3 ? -W / 2 : x * UNIT, 0, side === 0 ? D / 2 : side === 2 ? -D / 2 : z * UNIT);
        group.add(piece);
        const glass = std(colors.main, 0.9);
        Object.assign(glass, { transparent: true, opacity: 0.38, depthWrite: false });
        add(box(1.15, 2.3, 0.1), glass, 0, 1.15, 0.02, piece).castShadow = false;
      }
      onWall = side;
      return new Vector3(x * UNIT, y, z * UNIT);
    }
    if (!top) {
      top = 1.4; // nothing to stand on: a small stand
      add(new CylinderGeometry(0.04, 0.04, top, 10), timber, x * UNIT, top / 2, z * UNIT);
      add(new CylinderGeometry(0.36, 0.36, 0.06, 20), timber, x * UNIT, top - 0.03, z * UNIT);
      add(new CylinderGeometry(0.3, 0.34, 0.06, 20), timber, x * UNIT, 0.03, z * UNIT);
    }
    return new Vector3(x * UNIT, top + (kind === "R" ? 0.39 : 0.29), z * UNIT);
  };
  const SPOT = { A: place("A"), B: place("B"), R: place("R") };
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
    if (name === "A" && onWall >= 0) {
      const g = new Group(); // flat on the wall, facing the room
      g.position.set(x, y, z);
      g.rotation.y = (onWall * Math.PI) / 2 + Math.PI;
      group.add(g);
      add(soft(0.62, 0.36, 0.07, 0.02), pcb, 0, 0, -0.06, g);
      add(box(0.26, 0.22, 0.07), tin, -0.1, 0, 0, g);
      add(box(0.12, 0.12, 0.1), device.A.light, 0.18, 0, 0, g);
      continue;
    }
    add(soft(0.6, 0.07, 0.34, 0.02), pcb, x, y - 0.25, z);
    add(box(0.26, 0.07, 0.22), tin, x - 0.1, y - 0.19, z);
    add(box(0.1, 0.09, 0.1), device[name].light, x + 0.18, y - 0.18, z);
  }
  // the distance sensor beside Board B: two round eyes looking past the doorway
  const { B, R } = SPOT;
  const eye = new Group();
  eye.position.copy(B);
  eye.rotation.y = Math.atan2(line.dz, -line.dx);
  add(box(0.07, 0.2, 0.3), std("#2f62a8", 0.5), -0.36, -0.14, 0, eye);
  for (const z of [-0.075, 0.075]) add(new CylinderGeometry(0.055, 0.055, 0.1, 14), tin, -0.42, -0.12, z, eye).rotation.z = Math.PI / 2;
  group.add(eye);

  add(soft(0.42, 0.14, 0.75, 0.04), std("#e4e6e8", 0.5), R.x - 0.02, R.y - 0.31, R.z);
  add(box(0.03, 0.04, 0.5), device.R.light, R.x + 0.2, R.y - 0.31, R.z);
  for (const s of [-0.3, 0.3]) add(new CylinderGeometry(0.025, 0.03, 0.62, 8), tin, R.x - 0.15, R.y, R.z + s).rotation.x = s * 0.5;

  const spot = {
    ...SPOT,
    door: new Vector3(doorItem.x * UNIT, DOOR.height + 0.15, doorItem.z * UNIT),
    eye: new Vector3(B.x + line.dx * 0.45, B.y, B.z + line.dz * 0.45),
    eyeEnd: new Vector3(line.x * UNIT, B.y, line.z * UNIT),
  };
  return { group, door, edge, wash, floor, device, spot, low, corner };
}
