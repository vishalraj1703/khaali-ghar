// Room: the live 3D room. We know THAT something moved, never who or where.

import { lazy, Suspense } from "react";
import { useLayout, type HomeData } from "../data/hooks";
import { isDemo } from "../data/mode";
import { EXAMPLE } from "../components/room3d/layout";
import { Icon } from "../components/Icon";

const Room3D = lazy(() => import("../components/room3d/Room3D")); // big, so it loads only when needed

export function Room({ home }: { home: HomeData }) {
  const { live, offline, recent } = home;
  const { layout, failed } = useLayout();
  const room = layout ?? (isDemo() ? EXAMPLE : null); // never show somebody else's room as your home
  const line = (name: string, link?: { ok: boolean; level: number }) => {
    const ok = !offline && !!link?.ok;
    const moving = ok && link.level >= 3;
    return (
      <section className={`card row tone-${!ok ? "warn" : moving ? "move" : "quiet"}`}>
        <span className="row-icon">
          <Icon name={!ok ? "wifiOff" : moving ? "waves" : "wifi"} />
        </span>
        <div className="row-text">
          <b>{name}</b>
          <span className="sub">{!ok ? "Not heard right now" : moving ? "Disturbed: something is moving" : "Steady, like an empty room"}</span>
        </div>
        {ok && <b className="num">{link.level.toFixed(1)}×</b>}
      </section>
    );
  };

  return (
    <>
      <Suspense fallback={<section className="card sub center">Opening the room…</section>}>
        {room ? (
          <Room3D layout={room} live={live} offline={offline} recent={recent} />
        ) : (
          <section className="card center">
            {failed ? "We could not load your room. Please check your internet." : layout === null ? "Arrange your room once, and you can watch it live here in 3D." : "Opening the room…"}
          </section>
        )}
      </Suspense>
      <a className={layout === null && !isDemo() ? "btn primary big" : "btn"} href="#setup">
        <Icon name="room" /> {layout ? "Change your room" : "Set up your room"}
      </a>
      {line("WiFi from our sender", live?.links.A)}
      {line("WiFi from the home router", live?.links.R)}
      <section className={`card row tone-${live?.doorway === "crossed" ? "move" : live?.doorway ? "quiet" : "warn"}`}>
        <span className="row-icon">
          <Icon name="room" />
        </span>
        <div className="row-text">
          <b>Doorway sensor</b>
          <span className="sub">
            {offline || !live?.doorway ? "Getting ready" : live.doorway === "crossed" ? "Something crossed the doorway" : "Nobody in the doorway"}
          </span>
        </div>
      </section>
      <p className="sub hint">1.0× means like the empty room. 3× or more means something moved.</p>
    </>
  );
}
