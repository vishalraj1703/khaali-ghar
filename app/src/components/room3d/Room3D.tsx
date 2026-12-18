// The live room in 3D. Load it with React.lazy, because three.js is big:
//   const Room3D = lazy(() => import("../components/room3d/Room3D"));
// We know THAT something moved, never where or who. The walking figure is a drawing, and the screen says so.

import { useEffect, useRef, useState } from "react";
import type { Live } from "../../data/types";
import type { Layout } from "./layout";
import { Plan } from "./Plan";
import { createScene, type RoomScene } from "./scene";
import { roomView } from "./view";
import "./room3d.css";

interface Props {
  layout: Layout;
  live: Live | null;
  offline: boolean;
  recent: number[]; // the last levels, newest last
}

export default function Room3D({ layout, live, offline, recent }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<RoomScene | null>(null);
  const [flat, setFlat] = useState(false); // true = no WebGL, show the plan
  const view = roomView(live, offline, recent);

  useEffect(() => {
    scene.current = createScene(host.current!, layout, setFlat);
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [layout]);

  useEffect(() => scene.current?.update(view)); // after every render: about one a second

  return (
    <figure className="r3d">
      <div className={`r3d-stage${view.offline ? " is-offline" : ""}`} role="img" aria-label={`Live room. ${view.words}`}>
        <div ref={host} className="r3d-host" hidden={flat} />
        {flat && <Plan view={view} layout={layout} />}
        {view.figure && !flat && <p className="r3d-drawing">Drawing only, not the exact place</p>}
        {view.offline ? (
          <p className="r3d-offline">{view.title}</p>
        ) : (
          <p className={`r3d-state r3d-${view.tone}`}>{view.title}</p>
        )}
      </div>
      <figcaption>We know something moved, not who or where.</figcaption>
    </figure>
  );
}
