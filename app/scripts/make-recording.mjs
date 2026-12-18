// Builds src/data/recording.json from our real test recording (web/replay.json).
// Run with: npm run recording
// Output: movement level once a second, where 1 = the empty room.

import { readFileSync, writeFileSync } from "node:fs";

const replay = JSON.parse(readFileSync(new URL("../../web/replay.json", import.meta.url), "utf8"));

const part = (name) => replay.filter((p) => p.r === name).map((p) => p.w);
const empty = part("Empty room");
const walking = part("Person walking");

const sorted = [...empty].sort((a, b) => a - b);
const emptyMedian = sorted[sorted.length >> 1];

// The replay has 2 points a second; keep every second one.
const level = (list) =>
  list.filter((_, i) => i % 2 === 0).map((w) => Math.round((w / emptyMedian) * 100) / 100);

const out = { empty: level(empty), walking: level(walking) };
writeFileSync(new URL("../src/data/recording.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`recording.json: ${out.empty.length} s empty room, ${out.walking.length} s walking`);
