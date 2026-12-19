// Our real door test of 18 December, exactly as Board B reported it: somebody comes in four times.

import { before, entries, type Second } from "../data/recording";

const [W, H, TOP] = [280, 92, 21];
const x = (i: number, n: number) => 4 + (i / (n - 1)) * (W - 8);
const y = (v: number) => H - (Math.min(v, TOP) / TOP) * (H - 8);

// A line with gaps where the link was not heard.
function line(rows: Second[], link: "A" | "R") {
  let pen = "M";
  return rows
    .map((s, i) => {
      const v = s[link];
      if (v === null) {
        pen = "M";
        return "";
      }
      const p = `${pen}${x(i, rows.length).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = "L";
      return p;
    })
    .join("");
}

function Panel({ name, rows }: { name: string; rows: Second[] }) {
  const peak = (link: "A" | "R") => Math.max(...rows.map((s) => s[link] ?? 0)).toFixed(1);
  const from = rows.findIndex((s) => s.door);
  const to = rows.findLastIndex((s) => s.door);
  return (
    <div className="dt-panel">
      <p>
        <b>{name}</b> <span className="num">router {peak("R")}×</span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H + 16}`}
        role="img"
        aria-label={`${name}: the router signal reached ${peak("R")} times the empty room, Board A's signal ${peak("A")} times. Doorway ${from < 0 ? "clear" : `crossed for about ${to - from + 1} seconds`}.`}
      >
        <line className="dt-base" x1="4" x2={W - 4} y1={y(0)} y2={y(0)} />
        <line className="dt-limit" x1="4" x2={W - 4} y1={y(3)} y2={y(3)} />
        <path className="dt-a" d={line(rows, "A")} />
        <path className="dt-r" d={line(rows, "R")} />
        {from >= 0 && <rect className="dt-door" x={x(from, rows.length)} width={x(to, rows.length) - x(from, rows.length)} y={H + 6} height="7" rx="3.5" />}
      </svg>
    </div>
  );
}

export function DoorTest() {
  return (
    <section className="card door-test">
      <h2>Our real test</h2>
      <p className="sub">18 December, one room, one person. Real readings from Board B, nothing changed. Each picture is about 28 seconds.</p>
      <ul className="dt-key sub">
        <li className="dt-r">Router's WiFi</li>
        <li className="dt-a">Board A's WiFi</li>
        <li className="dt-limit">3× limit</li>
        <li className="dt-door">Doorway crossed</li>
      </ul>
      <div className="dt-grid">
        <Panel name="Empty room" rows={before} />
        {entries.map((rows, i) => (
          <Panel key={i} name={`Came in, time ${i + 1}`} rows={rows} />
        ))}
      </div>
      <p className="sub">The doorway sensor and the router's WiFi each saw all 4 entries, so if the doorway sensor fails, the WiFi alone still notices somebody coming in. Board A's signal saw none of them here. Gaps: that signal was not heard for a few seconds.</p>
    </section>
  );
}
