// The flat plan, for phones where 3D does not work. Same layout as web/template.html.

import type { LinkView, RoomView } from "./view";

function Link({ d, link }: { d: string; link: LinkView }) {
  return (
    <path
      className={`r3d-line r3d-${link.tone}`}
      d={d}
      strokeWidth={3 + link.strength * 7}
      strokeDasharray={link.tone === "off" ? "8 8" : undefined}
    />
  );
}

export function Plan({ view }: { view: RoomView }) {
  const beam = { clear: "quiet", crossed: "move", off: "off" }[view.beam];
  return (
    <svg className="r3d-plan" viewBox="0 0 400 400" aria-hidden="true">
      <rect className={`r3d-wall r3d-${view.tone}`} x="20" y="20" width="360" height="360" rx="4" />
      <g className="r3d-furniture">
        <rect x="34" y="34" width="134" height="72" rx="5" />
        <rect x="216" y="34" width="150" height="266" rx="8" />
        <rect x="226" y="248" width="130" height="40" rx="8" />
        <rect x="24" y="186" width="18" height="60" rx="3" />
      </g>
      <path d="M50 380h96" stroke="#101112" strokeWidth="8" />
      <path className="r3d-swing" d="M50 380V300A80 80 0 0 1 130 380" />
      <Link d="M112 98L232 300" link={view.A} />
      <Link d="M34 216L232 300" link={view.R} />
      <path className={`r3d-line r3d-${beam}`} d="M232 300L22 336" strokeWidth={view.beam === "crossed" ? 7 : 3} strokeDasharray={beam === "off" ? "8 8" : undefined} />
      <g className="r3d-devices">
        <circle cx="112" cy="98" r="8" />
        <circle cx="232" cy="300" r="8" />
        <circle cx="34" cy="216" r="8" />
      </g>
      <g className="r3d-names">
        <text x="112" y="82" textAnchor="middle">Board A</text>
        <text x="246" y="324">Board B</text>
        <text x="46" y="204">Router</text>
        <text x="98" y="370" textAnchor="middle">Door</text>
      </g>
    </svg>
  );
}
