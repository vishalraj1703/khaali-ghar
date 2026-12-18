// Set up your room: arrange the picture of the room, get tips for placing the boards, and teach the empty room.
// The picture does not change how we sense. The last step does: Board B learns how this empty room feels.

import { lazy, Suspense, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import * as api from "../data/api";
import { isDemo } from "../data/mode";
import { useLayout, type HomeData } from "../data/hooks";
import { Icon } from "../components/Icon";
import { RoomPlan } from "../components/room3d/Plan";
import { EXAMPLE, KINDS, MAX_ITEMS, move, NEW_ROOM, resize, settle, SIZE, tips, WALLS, type Kind, type Layout } from "../components/room3d/layout";
import "../components/room3d/room3d.css";

const Room3D = lazy(() => import("../components/room3d/Room3D"));
const FURNITURE = (Object.keys(KINDS) as Kind[]).filter((k) => !KINDS[k].must);

export function Setup({ home }: { home: HomeData }) {
  const { layout, failed } = useLayout();
  if (failed) return <section className="card">We could not load your room. Please check your internet and open this page again.</section>;
  if (layout === undefined) return <section className="card sub center">Opening your room…</section>;
  return <Editor start={layout ?? (isDemo() ? EXAMPLE : NEW_ROOM)} isNew={!layout} home={home} />;
}

function Editor({ start, isNew, home }: { start: Layout; isNew: boolean; home: HomeData }) {
  const { live, offline } = home;
  const [layout, setLayout] = useState(start);
  const [selected, setSelected] = useState(-1);
  const [solid, setSolid] = useState(false); // 3D or plan
  const [saved, setSaved] = useState(!isNew);
  const [note, setNote] = useState("");
  const grab = useRef<{ i: number; dx: number; dz: number } | null>(null);
  const item = layout.items[selected];

  const change = (next: Layout) => {
    setLayout(next);
    setSaved(false);
    setNote("");
  };
  const edit = (i: number, x: number, z: number, turn = layout.items[i].turn) =>
    change(move(layout, i, x, z, turn));

  // Where a finger is on the plan, in metres.
  const spot = (e: PointerEvent<SVGGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.ownerSVGElement!.getScreenCTM()!.inverse());
    return { x: p.x, z: p.y };
  };
  const onItem = {
    down(i: number, e: PointerEvent<SVGGElement>) {
      const p = spot(e);
      setSelected(i);
      grab.current = { i, dx: layout.items[i].x - p.x, dz: layout.items[i].z - p.z };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    move(e: PointerEvent<SVGGElement>) {
      if (!grab.current) return;
      const p = spot(e);
      edit(grab.current.i, p.x + grab.current.dx, p.z + grab.current.dz);
    },
    up: () => void (grab.current = null),
    key(i: number, e: KeyboardEvent<SVGGElement>) {
      const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
      if (!step && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      setSelected(i);
      if (step) edit(i, layout.items[i].x + step[0], layout.items[i].z + step[1]);
    },
  };

  const add = (kind: Kind) => {
    const z = KINDS[kind].onWall ? -layout.d / 2 : 0;
    change({ ...layout, items: [...layout.items, settle({ kind, x: 0, z, turn: 0 }, layout)] });
    setSelected(layout.items.length);
  };
  const remove = () => {
    change({ ...layout, items: layout.items.filter((_, i) => i !== selected) });
    setSelected(-1);
  };
  const save = async () => {
    try {
      await api.saveLayout(layout);
      setSaved(true);
      setNote("Saved. Open the Room tab to see it live.");
    } catch {
      setNote("That did not go through. Please check your internet and try again.");
    }
  };
  const learn = async () => {
    try {
      await api.learnRoom();
      setNote("Learning starts in one minute. Please leave the room and close the door.");
    } catch {
      setNote("That did not go through. Please check your internet and try again.");
    }
  };

  const size = (label: string, key: "w" | "d") => {
    const set = (by: number) => {
      const v = Math.min(SIZE.max, Math.max(SIZE.min, Math.round((layout[key] + by) * 4) / 4));
      change(resize(layout, key === "w" ? v : layout.w, key === "d" ? v : layout.d));
    };
    return (
      <div className="stepper" role="group" aria-label={label}>
        <span>{label}</span>
        <button aria-label={`${label}: smaller`} disabled={layout[key] <= SIZE.min} onClick={() => set(-0.25)}>−</button>
        <b className="num">{layout[key].toFixed(2)} m</b>
        <button aria-label={`${label}: bigger`} disabled={layout[key] >= SIZE.max} onClick={() => set(0.25)}>+</button>
      </div>
    );
  };

  return (
    <>
      <div className="col col-big">
      <section className="card">
        <h2>1. Arrange your room</h2>
        <p className="sub">{isNew ? "Start from this example. " : ""}Touch a thing and move it. Doors and windows stick to the walls.</p>
        <div className="choice two setup-view" role="group" aria-label="View">
          <button aria-pressed={!solid} onClick={() => setSolid(false)}>Plan</button>
          <button aria-pressed={solid} onClick={() => setSolid(true)}>3D</button>
        </div>
        {solid ? (
          <Suspense fallback={<p className="sub center">Opening the room…</p>}>
            <Room3D layout={layout} live={live} offline={offline} recent={home.recent} />
          </Suspense>
        ) : (
          <>
            <RoomPlan layout={layout} selected={selected} onItem={onItem} />
            <div className="setup-item">
              <b>{item ? KINDS[item.kind].name : "Touch a thing"}</b>
              <button className="btn" disabled={!item || KINDS[item.kind].onWall} onClick={() => edit(selected, item.x, item.z, (item.turn + 1) % 4)}>Turn</button>
              <button className="btn" disabled={!item || KINDS[item.kind].must} onClick={remove}>Remove</button>
            </div>
          </>
        )}
      </section>
      </div>

      <div className="col">
      <section className="card" hidden={solid}>
            <h2>Furniture and size</h2>
            <div className="chips">
              {FURNITURE.map((k) => (
                <button key={k} disabled={layout.items.length >= MAX_ITEMS} onClick={() => add(k)}>+ {KINDS[k].name}</button>
              ))}
            </div>
            {isNew && !isDemo() && (
              <button className="btn" onClick={() => change(EXAMPLE)}>
                Use the room from the demo
              </button>
            )}
            {size("Width", "w")}
            {size("Length", "d")}
            <div className="stepper" role="group" aria-label="Wall colour">
              <span>Walls</span>
              {Object.entries(WALLS).map(([key, c]) => (
                <button key={key} className="swatch" aria-label={c.name} title={c.name} aria-pressed={layout.wall === key} style={{ background: c.main }} onClick={() => change({ ...layout, wall: key })} />
              ))}
            </div>
      </section>

      <section className="card">
        <h2>2. Place the boards</h2>
        <ul className="events">
          {tips(layout).map((t) => (
            <li key={t.text} className={`tone-${t.ok ? "quiet" : "warn"}`}>
              <Icon name={t.ok ? "check" : "alert"} size={22} />
              <span>{t.text}</span>
            </li>
          ))}
        </ul>
        <button className="btn primary" disabled={saved} onClick={save}>{saved ? "Saved" : "Save my room"}</button>
      </section>

      <section className="card">
        <h2>3. Teach the empty room</h2>
        <p>Every room feels different to WiFi, so Board B learns yours. Do this again when you move the boards or big furniture.</p>
        <button className="btn setup-learn" disabled={!live || offline || live.learning} onClick={learn}>
          {live?.learning && !offline ? "Learning… please stay out" : "Learn my empty room"}
        </button>
        <p className="sub">You have one minute to leave. Then walk in once, to test it. The picture above is only a drawing, the sensing does not use it.</p>
      </section>

      <a className="btn" href="#room">Back to Room</a>
      </div>
      {note && <p className="toast" role="status" key={note}>{note}</p>}
    </>
  );
}
