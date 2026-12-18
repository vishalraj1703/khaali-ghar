// The house at night with its WiFi rings. Calm rings when it is quiet; faster and bent when something moves.
// Only transform and opacity are animated, so it stays smooth on slow phones.

import { useEffect, useRef } from "react";

interface Props {
  strength?: number; // 0 calm .. 1 very disturbed
  moving?: boolean;
  off?: boolean; // nothing is known: no rings
}

const RINGS = 4;
const MS = 5_200;

export function HouseSignal({ strength = 0, moving = false, off = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rings = [...box.current!.querySelectorAll<HTMLElement>(".house-ring")];
    running.current = rings.map((r, i) =>
      r.animate(
        [
          { transform: "scale(0.3) rotate(0deg)", opacity: 0 },
          { opacity: 0.85, offset: 0.15 },
          { transform: "scale(1) rotate(50deg)", opacity: 0 },
        ],
        { duration: MS, iterations: Infinity, delay: (-i * MS) / RINGS },
      ),
    );
    return () => running.current.forEach((a) => a.cancel());
  }, []);

  useEffect(() => {
    for (const a of running.current) a.updatePlaybackRate(moving ? 1.8 + strength * 1.4 : 1);
  }, [moving, strength]);

  return (
    <div ref={box} className={`house${moving ? " is-moving" : ""}${off ? " is-off" : ""}`} aria-hidden="true">
      {Array.from({ length: RINGS }, (_, i) => (
        <i key={i} className="house-ring" />
      ))}
      <svg viewBox="0 0 120 120">
        <path className="house-body" d="M60 22 100 55V98a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V55z" />
        <path className="house-roof" d="M11 60 60 19l49 41" />
        <path className="house-door" d="M67 103V75a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4v28z" />
        <rect className="house-window" x="34" y="62" width="21" height="21" rx="3" />
        <path className="house-bars" d="M44.5 62v21M34 72.5h21" />
      </svg>
    </div>
  );
}
