// The last minute of real readings, sliding smoothly to the left. Above the dashed line = movement.
// Below it four rows show what each second looked like: the doorway sensor, the two kinds of WiFi change that our
// recordings can tell apart (slow like a person, fast and steady like a fan), and a phone in use close by.

import { useEffect, useRef } from "react";
import { signOf, type HomeData, type Sign } from "../data/hooks";
import { Icon, type IconName } from "./Icon";

const ROWS = ["Door sensor", "Person?", "Fan", "Phone?"];
const ROW = 24;
const SECONDS = 60;
const LIMIT = 3;
const [LOW, HIGH] = [0.6, 14];
const height = (level: number) => Math.log(Math.min(HIGH, Math.max(LOW, level)) / LOW) / Math.log(HIGH / LOW);

function words({ live, offline }: HomeData): [IconName, string, string] {
  if (!live || offline) return ["wifiOff", "No signal", "warn"];
  if (live.learning) return ["checking", "Learning the empty room", "quiet"];
  const { like, door } = signOf(live);
  if (door) return ["room", like === "person" ? "Doorway crossed, something moves" : "Something in the doorway", "move"];
  if (like === "person") return ["waves", "Slow movement, could be a person", "move"];
  if (like === "fan") return ["fan", "Fast and steady, like a fan", "warn"];
  return ["check", "Calm, like the empty room", "quiet"];
}

// Also used by the replay of an incident: then `title` says so, and a second may pass faster (`pace`, in ms).
export function LiveGraph({ home, title = "Live signal", pace = 1000 }: { home: HomeData; title?: string; pace?: number }) {
  const { recent, signs } = home;
  const off = !home.live || home.offline;
  const canvas = useRef<HTMLCanvasElement>(null);
  const data = useRef<{ points: number[]; signs: Sign[]; at: number; off: boolean; pace: number }>({ points: recent, signs, at: 0, off, pace });

  useEffect(() => {
    data.current = { points: recent, signs, at: performance.now(), off, pace };
  }, [recent, signs, off, pace]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const css = getComputedStyle(el);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const [quiet, move, warn, line, grey, ink] = ["--quiet", "--move", "--warn", "--mut", "--line", "--ink"].map(color);
    const font = `600 12px ${css.fontFamily}`;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let [w, h, full, frame, last, seen] = [0, 0, 0, 0, 0, false];

    const draw = (now: number) => {
      const { points, signs: kinds, at, off: dead, pace: ms } = data.current;
      c.clearRect(0, 0, w, full);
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
      const slide = still ? 1 : Math.min(1, (now - at) / ms);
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
      // the same curve in parts: green below the limit, red above it, amber while it looks like a fan
      const isFan = (i: number) => kinds[i]?.like === "fan";
      const zone = (top: number, bottom: number, fan: boolean) => {
        const p = new Path2D();
        points.forEach((_, i) => isFan(i) === fan && p.rect(x(i) - step / 2, top, step + (i === points.length - 1 ? step : 0.5), bottom - top));
        return p;
      };
      for (const [part, paint] of [[zone(limit, h, false), dead ? grey : quiet], [zone(0, limit, false), dead ? grey : move], [zone(0, h, true), dead ? grey : warn]] as const) {
        c.save();
        c.clip(part);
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

      // the rows: a solid block for the door, slow waves for a person, quick small ones for a fan, dots for a phone
      const is = [(s: Sign) => s.door, (s: Sign) => s.like === "person", (s: Sign) => s.like === "fan", (s: Sign) => !!s.phone];
      ROWS.forEach((name, row) => {
        const y0 = h + 8 + row * ROW;
        const mid = y0 + ROW / 2 - 2;
        const paint = dead ? grey : row >= 2 ? warn : move;
        c.fillStyle = grey;
        c.globalAlpha = 0.5;
        c.fillRect(0, mid, w, 1);
        c.globalAlpha = 1;
        for (let i = 0; i < kinds.length; i++) {
          if (!is[row](kinds[i])) continue;
          const from = i;
          while (i + 1 < kinds.length && is[row](kinds[i + 1])) i++;
          const [a, b] = [x(from) - step / 2, Math.min(w, x(i) + step / 2)];
          c.fillStyle = c.strokeStyle = paint;
          if (!row) {
            c.beginPath();
            c.roundRect(a, y0 + 2, Math.max(6, b - a), ROW - 8, 4);
            c.fill();
            continue;
          }
          if (row === 3) {
            for (let p = a + 3; p <= b; p += 9) {
              c.beginPath();
              c.arc(p, mid, 2.5, 0, 2 * Math.PI);
              c.fill();
            }
            continue;
          }
          const [long, tall] = row === 1 ? [22, 7] : [5, 4];
          c.lineWidth = row === 1 ? 2.5 : 1.5;
          c.beginPath();
          for (let p = a; p <= b; p += 1) c.lineTo(p, mid + Math.sin(((p - a) / long) * 2 * Math.PI) * tall);
          c.stroke();
        }
        c.font = font;
        const wide = c.measureText(name).width + 34;
        const fade = c.createLinearGradient(0, 0, wide, 0);
        fade.addColorStop(0.75, "#000");
        fade.addColorStop(1, "transparent");
        c.fillStyle = fade;
        c.globalCompositeOperation = "destination-out"; // clear the place behind the name
        c.fillRect(0, y0 - 2, wide, ROW);
        c.globalCompositeOperation = "source-over";
        c.fillStyle = kinds.length && is[row](kinds[kinds.length - 1]) ? ink : line;
        c.fillText(name, 18, mid + 4.5);
      });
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
      [w, full] = [el.clientWidth, el.clientHeight];
      h = full - ROWS.length * ROW - 8;
      [el.width, el.height] = [w * sharp, full * sharp];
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
  const [icon, text, tone] = words(home);
  return (
    <section className="card graph">
      <div className="graph-top">
        <h2>{title}</h2>
        {!off && now !== undefined && <b className={`num tone-${tone}`}>{now.toFixed(1)}×</b>}
      </div>
      <p className={`graph-like tone-${tone}`} key={text}>
        <Icon name={icon} size={20} /> {text}
      </p>
      <canvas ref={canvas} role="img" aria-label="The signal in the last minute, and what it looked like" />
      <p className="sub">The last minute. 1× is like the empty room, the dashed line is 3×. "Phone?" is any phone in use close by, maybe your own.</p>
    </section>
  );
}
