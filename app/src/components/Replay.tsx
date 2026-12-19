// Plays an incident again, like a video: the room, the signals and what happened, second by second.
// It is drawn from the board's saved readings. No camera, so it shows movement, not a person's face or place.

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { signOf, useLayout, type HomeData } from "../data/hooks";
import { isDemo } from "../data/mode";
import { mmss } from "../data/time";
import type { Frame, HomeEvent, Live } from "../data/types";
import { Icon } from "./Icon";
import { LiveGraph } from "./LiveGraph";
import { EXAMPLE } from "./room3d/layout";

const Room3D = lazy(() => import("./room3d/Room3D"));

// One entry for every second. A second that never reached AWS stays empty, and the replay says "no signal".
function timeline(frames: Frame[]): (Live | null)[] {
  const from = Date.parse(frames[0].ts);
  const list: (Live | null)[] = Array(Math.round((Date.parse(frames.at(-1)!.ts) - from) / 1000) + 1).fill(null);
  for (const f of frames)
    list[Math.round((Date.parse(f.ts) - from) / 1000)] = { ...f, deviceId: "", online: true, armed: true, distanceCm: null, mode: "away", learning: false };
  return list.map((l, i) => l ?? list[i - 1] ?? null); // one lost second: keep the one before it
}

export function Replay({ frames, events }: { frames: Frame[]; events: HomeEvent[] }) {
  const seconds = useMemo(() => timeline(frames), [frames]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const { layout } = useLayout();
  const end = seconds.length - 1;
  const running = playing && at < end;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setAt((i) => Math.min(end, i + 1)), 1000 / speed);
    return () => clearInterval(t);
  }, [running, speed, end]);

  const now = Date.parse(frames[0].ts) + at * 1000;
  const { home, recent } = useMemo(() => {
    const past = seconds.slice(Math.max(0, at - 59), at + 1);
    const recent = past.map((l) => l?.level ?? 0);
    const signs = past.map((l) => (l ? signOf(l) : { like: "none" as const, door: false }));
    const home: HomeData = { live: seconds[at], recent, signs, doorAt: null, offline: !seconds[at], alert: null };
    return { home, recent };
  }, [seconds, at]);
  const said = events.findLast((e) => Date.parse(e.ts) <= now && Date.parse(e.ts) >= Date.parse(frames[0].ts));
  const room = layout ?? EXAMPLE;

  return (
    <section className="replay noprint" aria-label="Replay of the incident">
      <div className="replay-room">
      <div className="card replay-head">
        <h2>Replay</h2>
        <b className="num">{new Date(now).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" })}</b>
      </div>
      <Suspense fallback={<section className="card room-wait">Opening the room…</section>}>
        <Room3D layout={room} live={home.live} offline={home.offline} recent={recent} />
      </Suspense>
      <div className="card replay-bar">
        <button
          className="btn primary"
          onClick={() => {
            if (at >= end) setAt(0);
            setPlaying(!running);
          }}
        >
          <Icon name={running ? "pause" : "play"} /> {running ? "Pause" : at >= end ? "Play again" : "Play"}
        </button>
        <input type="range" min={0} max={end} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Move through the replay" />
        <span className="num sub">{mmss(at)} / {mmss(end)}</span>
        <button className="btn" onClick={() => setSpeed(speed === 1 ? 4 : 1)} aria-label={`Speed ${speed} times`}>{speed}×</button>
      </div>
      </div>
      <div className="replay-side">
      <LiveGraph home={home} title="Signal" pace={1000 / speed} />
      <p className="card replay-said" aria-live="polite">{said?.text ?? "Before it started"}</p>
      <p className="sub hint">
        Drawn from {isDemo() ? "a recording of our test" : "the board's own readings"}, one every second.{layout ? "" : " The room is an example."} It shows movement, not who it was. The locked record covers the events, not this replay.
      </p>
      </div>
    </section>
  );
}
