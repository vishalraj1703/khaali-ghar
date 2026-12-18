// The last minute of real readings, sliding smoothly to the left. Above the dashed line = movement.

import { useEffect, useRef } from "react";

const SECONDS = 60;
const LIMIT = 3;
const [LOW, HIGH] = [0.6, 14];
const height = (level: number) => Math.log(Math.min(HIGH, Math.max(LOW, level)) / LOW) / Math.log(HIGH / LOW);

export function LiveGraph({ recent, off }: { recent: number[]; off: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const data = useRef({ points: recent, at: 0, off });

  useEffect(() => {
    data.current = { points: recent, at: performance.now(), off };
  }, [recent, off]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const css = getComputedStyle(el);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const [quiet, move, line, grey] = [color("--quiet"), color("--move"), color("--mut"), color("--line")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let [w, h, frame, last, seen] = [0, 0, 0, 0, false];

    const draw = (now: number) => {
      const { points, at, off: dead } = data.current;
      c.clearRect(0, 0, w, h);
      const y = (v: number) => h - 6 - height(v) * (h - 16);
      const limit = y(LIMIT);
      c.setLineDash([3, 6]);
      c.lineWidth = 1;
      c.strokeStyle = line;
      c.beginPath();
      c.moveTo(0, limit);
      c.lineTo(w, limit);
      c.stroke();
      c.setLineDash([]);
      if (points.length < 2) return;

      const step = w / (SECONDS - 2);
      const slide = still ? 1 : Math.min(1, (now - at) / 1000);
      const x = (i: number) => w + (i - (points.length - 1) + 1 - slide) * step;
      const path = new Path2D();
      path.moveTo(x(0), y(points[0]));
      for (let i = 1; i < points.length; i++) {
        const mid = (x(i - 1) + x(i)) / 2;
        path.bezierCurveTo(mid, y(points[i - 1]), mid, y(points[i]), x(i), y(points[i]));
      }
      const area = new Path2D(path);
      area.lineTo(x(points.length - 1), h);
      area.lineTo(x(0), h);
      area.closePath();
      // the same curve twice: green below the limit, red above it
      for (const [top, bottom, paint] of [[limit, h, dead ? grey : quiet], [0, limit, dead ? grey : move]] as const) {
        c.save();
        c.beginPath();
        c.rect(0, top, w, bottom - top);
        c.clip();
        c.globalAlpha = 0.16;
        c.fillStyle = paint;
        c.fill(area);
        c.globalAlpha = 1;
        c.strokeStyle = paint;
        c.lineWidth = 2.5;
        c.lineJoin = "round";
        c.stroke(path);
        c.restore();
      }
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < (still ? 900 : 30)) return;
      last = now;
      draw(now);
    };
    const wake = () => {
      cancelAnimationFrame(frame);
      frame = seen && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const sized = new ResizeObserver(() => {
      const sharp = Math.min(devicePixelRatio, 2);
      [w, h] = [el.clientWidth, el.clientHeight];
      [el.width, el.height] = [w * sharp, h * sharp];
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      draw(performance.now());
    });
    const eye = new IntersectionObserver((e) => {
      seen = e[e.length - 1].isIntersecting;
      wake();
    });
    sized.observe(el);
    eye.observe(el);
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      eye.disconnect();
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  const now = recent.at(-1);
  return (
    <section className="card graph">
      <div className="graph-top">
        <h2>Last minute</h2>
        {!off && now !== undefined && <b className={`num tone-${now >= LIMIT ? "move" : "quiet"}`}>{now.toFixed(1)}×</b>}
      </div>
      <canvas ref={canvas} role="img" aria-label="Movement level in the last minute" />
      <p className="sub">1× is like the empty room. Above the dashed line something is moving.</p>
    </section>
  );
}
