// The recorded signals of our own tests, unchanged. Made by sensing/build_demo.py.

import type { State } from "./types";
import json from "./recording.json";

export interface Second {
  state: State; // what Board B decided that second
  level: number;
  A: number | null; // null = this link was not heard
  R: number | null;
  door: boolean;
}

const read = (rows: unknown) =>
  (rows as [State, number, number | null, number | null, number][]).map(([state, level, A, R, d]): Second => ({ state, level, A, R, door: !!d }));
const both = ({ A, R }: { A: number[]; R: number[] }) =>
  A.slice(0, R.length).map((a, i): Second => ({ state: "quiet", level: Math.max(a, R[i]), A: a, R: R[i], door: false }));

export const empty = both(json.empty); // 17 Dec, nobody in the room
export const fan = both(json.fan); // 17 Dec, only the fan
export const entries = json.entries.map(read); // 18 Dec, four times: somebody comes in, walks around, goes out
export const before = read(json.before); // the empty room just before them
