// The room as data: its size, and where the door, the furniture and the devices are. Families arrange it in "Set up
// your room". It is only for the picture: the sensing learns each empty room by itself and does not need it.
// Metres from the middle of the room. x: left to right, z: top to bottom on the plan.

export type Kind = "door" | "A" | "B" | "R" | "bed" | "desk" | "chair" | "sofa" | "wardrobe" | "tv" | "window" | "ac" | "clock";

export interface Item {
  kind: Kind;
  x: number;
  z: number;
  turn: number; // quarter turns, 0 to 3. For things on a wall: which wall (0 bottom, 1 right, 2 top, 3 left)
}

export interface Layout {
  w: number;
  d: number;
  wall: string; // a key of WALLS
  items: Item[];
}

// Width and depth on the floor in metres, before turning.
export const KINDS: Record<Kind, { name: string; w: number; d: number; onWall?: true; must?: true }> = {
  door: { name: "Door", w: 0.71, d: 0.1, onWall: true, must: true },
  A: { name: "Board A", w: 0.2, d: 0.12, must: true },
  B: { name: "Board B", w: 0.2, d: 0.12, must: true },
  R: { name: "Router", w: 0.14, d: 0.22, must: true },
  bed: { name: "Bed", w: 1.18, d: 2.09 },
  desk: { name: "Desk", w: 1.24, d: 0.56 },
  chair: { name: "Chair", w: 0.36, d: 0.36 },
  sofa: { name: "Sofa", w: 1.6, d: 0.7 },
  wardrobe: { name: "Wardrobe", w: 1, d: 0.5 },
  tv: { name: "TV", w: 1.1, d: 0.35 },
  window: { name: "Window", w: 0.6, d: 0.08, onWall: true },
  ac: { name: "AC", w: 0.68, d: 0.12, onWall: true },
  clock: { name: "Clock", w: 0.2, d: 0.06, onWall: true },
};

export const WALLS: Record<string, { name: string; main: string; top: string }> = {
  orange: { name: "Orange", main: "#b4571f", top: "#6e2026" },
  cream: { name: "Cream", main: "#b5a27c", top: "#8f7a54" },
  blue: { name: "Blue", main: "#3f6f95", top: "#274a68" },
  green: { name: "Green", main: "#5c8560", top: "#38583d" },
  pink: { name: "Pink", main: "#a8626f", top: "#74394a" },
  white: { name: "White", main: "#a3a6aa", top: "#85898f" },
};

export const SIZE = { min: 2, max: 6 };
export const MAX_ITEMS = 30;

// The room where we tested.
export const EXAMPLE: Layout = {
  w: 2.65, d: 2.65, wall: "orange",
  items: [
    { kind: "door", x: -0.75, z: 1.325, turn: 0 },
    { kind: "window", x: -0.21, z: -1.325, turn: 2 },
    { kind: "ac", x: -0.91, z: -1.325, turn: 2 },
    { kind: "clock", x: 0.34, z: -1.325, turn: 2 },
    { kind: "bed", x: 0.71, z: -0.25, turn: 0 },
    { kind: "desk", x: -0.68, z: -1.01, turn: 0 },
    { kind: "chair", x: -0.81, z: -0.52, turn: 0 },
    { kind: "A", x: -1.22, z: 0.2, turn: 0 }, // on the left wall, halfway between the desk and the door
    { kind: "B", x: 0.22, z: 0.77, turn: 0 },
    { kind: "R", x: -1.16, z: -1.03, turn: 0 },
  ],
};

// Where a new family starts.
export const NEW_ROOM: Layout = {
  w: 3, d: 3.5, wall: "cream",
  items: [
    { kind: "door", x: -0.8, z: 1.75, turn: 0 },
    { kind: "window", x: -0.5, z: -1.75, turn: 2 },
    { kind: "bed", x: 0.9, z: -0.7, turn: 0 },
    { kind: "desk", x: -0.87, z: -1.46, turn: 0 },
    { kind: "A", x: -1.4, z: 0.1, turn: 0 },
    { kind: "R", x: -1.3, z: -1.5, turn: 0 },
    { kind: "B", x: 0.2, z: 1.2, turn: 0 },
  ],
};

const clamp = (v: number, limit: number) => Math.min(Math.max(v, -Math.max(0, limit)), Math.max(0, limit));
const cm = (v: number) => Math.round(v * 100) / 100;

export const only = (l: Layout, kind: Kind) => l.items.find((i) => i.kind === kind)!;

// Keeps a thing inside the room, or on the nearest wall.
export function settle(item: Item, l: Layout): Item {
  const { w, d, onWall } = KINDS[item.kind];
  const [hw, hd] = [l.w / 2, l.d / 2];
  if (onWall) {
    const gaps = [hd - item.z, hw - item.x, hd + item.z, hw + item.x];
    const turn = gaps.indexOf(Math.min(...gaps));
    const along = turn % 2 ? cm(clamp(item.z, hd - w / 2 - 0.05)) : cm(clamp(item.x, hw - w / 2 - 0.05));
    return { ...item, turn, x: turn % 2 ? (turn === 1 ? hw : -hw) : along, z: turn % 2 ? along : turn === 0 ? hd : -hd };
  }
  const [a, b] = item.turn % 2 ? [d, w] : [w, d];
  return { ...item, x: cm(clamp(item.x, hw - a / 2)), z: cm(clamp(item.z, hd - b / 2)) };
}

const isDevice = (i: Item) => i.kind === "A" || i.kind === "B" || i.kind === "R";
// The furniture a device stands on.
const under = (l: Layout, device: Item) =>
  l.items.find((i) => !isDevice(i) && !KINDS[i.kind].onWall && inside(i, device.x, device.z).hit());

// A room of another size: everything keeps its distance to the wall it is closest to.
export function resize(l: Layout, w: number, d: number): Layout {
  const next = { ...l, w: cm(w), d: cm(d) };
  const items = l.items.map((i) => {
    const by = (isDevice(i) && under(l, i)) || i; // a device goes with the furniture it stands on
    return settle({ ...i, x: i.x + (Math.sign(by.x) * (next.w - l.w)) / 2, z: i.z + (Math.sign(by.z) * (next.d - l.d)) / 2 }, next);
  });
  return { ...next, items };
}

// Moves one thing, and the devices that stand on it.
export function move(l: Layout, index: number, x: number, z: number, turn: number): Layout {
  const old = l.items[index];
  const now = settle({ ...old, x, z, turn }, l);
  const riders = isDevice(old) || turn !== old.turn ? [] : l.items.filter((i) => isDevice(i) && under(l, i) === old);
  const items = l.items.map((i) =>
    i === old ? now : riders.includes(i) ? settle({ ...i, x: i.x + now.x - old.x, z: i.z + now.z - old.z }, l) : i,
  );
  return { ...l, items };
}

// The point (x, z) as seen from a thing: its own left-right and front-back.
export function inside(item: Item, x: number, z: number) {
  const a = (item.turn * Math.PI) / 2;
  const [dx, dz] = [x - item.x, z - item.z];
  const u = dx * Math.cos(a) + dz * Math.sin(a);
  const v = dz * Math.cos(a) - dx * Math.sin(a);
  const { w, d } = KINDS[item.kind];
  return { u, v, hit: (margin = 0) => Math.abs(u) <= w / 2 + margin && Math.abs(v) <= d / 2 + margin };
}

// Where the doorway sensor beside Board B must look: past the door, just inside the room, to the next wall.
export function sensorLine(l: Layout) {
  const b = only(l, "B");
  const door = only(l, "door");
  const inward = [[0, -1], [-1, 0], [0, 1], [1, 0]][door.turn];
  let dx = door.x + inward[0] * 0.45 - b.x;
  let dz = door.z + inward[1] * 0.45 - b.z;
  const long = Math.hypot(dx, dz) || 1;
  dx /= long;
  dz /= long;
  const toX = dx ? ((dx > 0 ? 1 : -1) * (l.w / 2) - b.x) / dx : Infinity;
  const toZ = dz ? ((dz > 0 ? 1 : -1) * (l.d / 2) - b.z) / dz : Infinity;
  const far = Math.max(0.3, Math.min(toX, toZ));
  return { dx, dz, far, x: b.x + dx * far, z: b.z + dz * far, across: 1 - Math.abs(dx * inward[0] + dz * inward[1]) };
}

export interface Tip {
  ok: boolean;
  text: string;
}

// Simple advice for placing the boards. It helps, but it is no promise: every room needs its own walking test.
export function tips(l: Layout): Tip[] {
  const [a, b, r, door] = (["A", "B", "R", "door"] as const).map((k) => only(l, k));
  const apart = (p: Item, q: Item) => Math.hypot(p.x - q.x, p.z - q.z);
  const line = sensorLine(l);
  return [
    apart(a, b) >= 1
      ? { ok: true, text: "Board A and Board B are far enough apart." }
      : { ok: false, text: "Move Board A further from Board B, to the other side of the room." },
    apart(r, b) >= 1
      ? { ok: true, text: "The router and Board B are far enough apart." }
      : { ok: false, text: "Move Board B further from the router." },
    line.across >= 0.45 && apart(b, door) <= 2.5
      ? { ok: true, text: "The doorway sensor can look across the door." }
      : { ok: false, text: "Put Board B beside the door, so its sensor looks across it and not straight at it." },
  ];
}
