// Where the drawn figure may walk: free floor, not through furniture and not back through the doorway line.
// This is only for the drawing. The boards do not know where anyone is.

import { inside, KINDS, only, sensorLine, type Layout } from "./layout";

type Point = [number, number]; // x, z in metres
const STEP = 0.1;

export interface Route {
  entry: Point[]; // from outside, through the door, into the room
  next(from: Point): Point[]; // a walk to some other free place
  out(from: Point): Point[]; // a walk back out through the door
  some(): Point;
}

export function makeRoute(l: Layout): Route {
  const door = only(l, "door");
  const b = only(l, "B");
  const line = sensorLine(l);
  const side = (x: number, z: number) => (x - b.x) * line.dz - (z - b.z) * line.dx; // which side of the doorway line
  const doorSide = Math.sign(side(door.x, door.z));
  const solid = l.items.filter((i) => !KINDS[i.kind].onWall);
  const [nx, nz] = [Math.floor(l.w / STEP), Math.floor(l.d / STEP)];
  const at = (c: number): Point => [((c % nx) + 0.5) * STEP - l.w / 2, (Math.floor(c / nx) + 0.5) * STEP - l.d / 2];

  const free = (pastLine: boolean) => {
    const ok = new Set<number>();
    for (let c = 0; c < nx * nz; c++) {
      const [x, z] = at(c);
      if (l.w / 2 - Math.abs(x) < 0.17 || l.d / 2 - Math.abs(z) < 0.17) continue;
      if (pastLine && side(x, z) * doorSide > -0.2) continue;
      if (solid.some((i) => inside(i, x, z).hit(0.13))) continue;
      ok.add(c);
    }
    return ok;
  };
  const near = (c: number) => {
    const x = c % nx;
    return [x > 0 ? c - 1 : -1, x < nx - 1 ? c + 1 : -1, c - nx, c + nx];
  };
  const flood = (start: number, ok: Set<number>) => {
    const from = new Map([[start, -1]]);
    for (const c of from.keys()) for (const n of near(c)) if (ok.has(n) && !from.has(n)) from.set(n, c);
    return from;
  };

  const walls = [[0, 1], [1, 0], [0, -1], [-1, 0]][door.turn];
  const doorIn: Point = [door.x - walls[0] * 0.3, door.z - walls[1] * 0.3];
  const doorOut: Point = [door.x + walls[0] * 0.15, door.z + walls[1] * 0.15];
  const far = ([x, z]: Point, [p, q]: Point) => Math.hypot(x - p, z - q);

  // The free area that is big enough and nearest to the door.
  let best: number[] = [];
  for (const pastLine of [true, false]) {
    const left = free(pastLine);
    const areas: number[][] = [];
    while (left.size) {
      const area = [...flood(left.values().next().value!, left).keys()];
      area.forEach((c) => left.delete(c));
      if (area.length >= 12) areas.push(area);
    }
    const gap = (area: number[]) => Math.min(...area.map((c) => far(at(c), doorIn)));
    best = areas.sort((p, q) => gap(p) - gap(q))[0] ?? [];
    if (best.length) break;
  }
  const area = new Set(best);
  const closest = (p: Point) => best.reduce((a, c) => (far(at(c), p) < far(at(a), p) ? c : a), best[0]);
  const any = () => best[Math.floor(Math.random() * best.length)];
  const clear = (p: Point, q: Point) => {
    const n = Math.ceil(far(p, q) / (STEP / 2));
    for (let i = 0; i <= n; i++) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n];
      if (!area.has(Math.floor((x + l.w / 2) / STEP) + nx * Math.floor((z + l.d / 2) / STEP))) return false;
    }
    return true;
  };

  const path = (here: Point, goal: number) => {
    const from = flood(closest(here), area);
    const cells: Point[] = [];
    for (let c = goal; c >= 0; c = from.get(c) ?? -1) cells.unshift(at(c));
    // straight where nothing is in the way
    const short: Point[] = [cells[0]];
    for (let i = 1; i < cells.length; i++) if (i === cells.length - 1 || !clear(short[short.length - 1], cells[i + 1])) short.push(cells[i]);
    return short;
  };

  return {
    entry: best.length ? [doorOut, doorIn, at(closest(doorIn))] : [doorOut, doorIn],
    some: () => (best.length ? at(any()) : doorIn),
    next(here) {
      if (!best.length) return [];
      let goal = any();
      for (let i = 0; i < 6; i++) {
        const c = any();
        if (far(at(c), here) > far(at(goal), here)) goal = c; // prefer a longer walk
      }
      return path(here, goal);
    },
    out: (here) => [...(best.length ? path(here, closest(doorIn)) : []), doorIn, doorOut],
  };
}
