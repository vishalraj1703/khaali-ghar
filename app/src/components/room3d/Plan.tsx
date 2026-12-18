// The room from above. Used to arrange the room, and as a flat picture on phones where 3D does not work.

import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { KINDS, only, sensorLine, type Item, type Layout } from "./layout";
import type { LinkView, RoomView } from "./view";

interface Props {
  layout: Layout;
  children?: ReactNode; // drawn under the devices
  wall?: string; // class for the wall's colour
  selected?: number;
  onItem?: {
    down(i: number, e: PointerEvent<SVGGElement>): void;
    move(e: PointerEvent<SVGGElement>): void;
    up(): void;
    key(i: number, e: KeyboardEvent<SVGGElement>): void;
  };
}

const isDevice = (i: Item) => i.kind === "A" || i.kind === "B" || i.kind === "R";

export function RoomPlan({ layout, children, wall = "r3d-off", selected, onItem }: Props) {
  const { w, d, items } = layout;
  const rim = 0.32;
  const text = Math.max(w, d) * 0.045;
  const all = items.map((item, index) => ({ item, index }));
  const draw = ({ item, index }: (typeof all)[number]) => {
    const k = KINDS[item.kind];
    const device = isDevice(item);
    const [bw, bd] = k.onWall ? [k.w, 0.12] : [k.w, k.d];
    const reach = Math.max(0, 0.36 - Math.min(bw, bd)) / 2; // small things are easier to touch
    return (
      <g
        key={index}
        className={`plan-item${device ? " is-device" : ""}${item.kind === "door" ? " is-door" : ""}${selected === index ? " is-selected" : ""}`}
        transform={`translate(${item.x} ${item.z})`}
        {...(onItem && {
          tabIndex: 0,
          role: "button",
          "aria-label": k.name,
          "aria-pressed": selected === index,
          onPointerDown: (e) => onItem.down(index, e),
          onPointerMove: onItem.move,
          onPointerUp: onItem.up,
          onPointerCancel: onItem.up,
          onKeyDown: (e) => onItem.key(index, e),
        })}
      >
        <g transform={`rotate(${k.onWall ? -item.turn * 90 : item.turn * 90})`}>
          {onItem && <rect className="plan-reach" x={-bw / 2 - reach} y={-bd / 2 - reach} width={bw + reach * 2} height={bd + reach * 2} />}
          <rect className="plan-box" x={-bw / 2} y={-bd / 2} width={bw} height={bd} rx={0.04} />
          {item.kind === "bed" && <path className="plan-detail" d={`M-0.5 -0.95h0.45v0.3h-0.45zM0.05 -0.95h0.45v0.3h-0.45z`} />}
          {item.kind === "sofa" && <path className="plan-detail" d="M-0.62 0.35V-0.12H0.62V0.35" />}
          {item.kind === "chair" && <path className="plan-detail" d="M-0.15 0.12H0.15" />}
          {item.kind === "door" && <path className="plan-detail" d={`M${-bw / 2} 0V${-bw}A${bw} ${bw} 0 0 1 ${bw / 2} 0`} />}
        </g>
        {!device && item.kind !== "chair" && item.kind !== "clock" && !(k.onWall && item.kind !== "door") && (
          <text y={text * 0.35} fontSize={text} {...(item.kind === "door" && { x: [0, -0.35, 0, 0.35][item.turn], y: [-0.28, 0, 0.4, 0][item.turn] })}>
            {k.name}
          </text>
        )}
        {device && (
          <text y={-0.14} fontSize={text}>
            {k.name}
          </text>
        )}
      </g>
    );
  };
  return (
    <svg className="plan" viewBox={`${-w / 2 - rim} ${-d / 2 - rim} ${w + rim * 2} ${d + rim * 2}`} aria-hidden={onItem ? undefined : true}>
      <rect className={`plan-wall ${wall}`} x={-w / 2} y={-d / 2} width={w} height={d} />
      {all.filter(({ item }) => !isDevice(item)).map(draw)}
      {children}
      {all.filter(({ item }) => isDevice(item)).map(draw)}
    </svg>
  );
}

export function Plan({ view, layout }: { view: RoomView; layout: Layout }) {
  const beam = { clear: "quiet", crossed: "move", off: "off" }[view.beam];
  const b = only(layout, "B");
  const end = sensorLine(layout);
  const link = (kind: "A" | "R", l: LinkView) => {
    const from = only(layout, kind);
    return (
      <path className={`r3d-line r3d-${l.tone}`} d={`M${from.x} ${from.z}L${b.x} ${b.z}`} strokeWidth={0.02 + l.strength * 0.05} strokeDasharray={l.tone === "off" ? "0.05 0.06" : undefined} />
    );
  };
  return (
    <RoomPlan layout={layout} wall={`r3d-${view.tone}`}>
      {link("A", view.A)}
      {link("R", view.R)}
      <path className={`r3d-line r3d-${beam}`} d={`M${b.x} ${b.z}L${end.x} ${end.z}`} strokeWidth={view.beam === "crossed" ? 0.05 : 0.02} strokeDasharray={beam === "off" ? "0.05 0.06" : undefined} />
    </RoomPlan>
  );
}
