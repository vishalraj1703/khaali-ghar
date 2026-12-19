// Room: the live 3D room. We know THAT something moved, never who or where.

import { lazy, Suspense } from "react";
import { useLayout, type HomeData } from "../data/hooks";
import { isDemo } from "../data/mode";
import { EXAMPLE } from "../components/room3d/layout";
import { Icon } from "../components/Icon";
import { LiveGraph } from "../components/LiveGraph";
import { TryIt } from "../components/TryIt";
import { LinkMeter, Meter } from "../components/LinkMeter";

const Room3D = lazy(() => import("../components/room3d/Room3D")); // big, so it loads only when needed

// The 3D room with its button. Also on Home when the screen is wide.
export function RoomNow({ home }: { home: HomeData }) {
  const { live, offline, recent } = home;
  const { layout, failed } = useLayout();
  const room = layout ?? (layout === null || isDemo() ? EXAMPLE : null); // not arranged yet: an example room, and we say so
  const opening = <section className="card room-wait">Opening the room…</section>;
  return (
    <div className="room-now">
      <Suspense fallback={opening}>
        {room ? (
          <Room3D layout={room} live={live} offline={offline} recent={recent} />
        ) : failed ? (
          <section className="card room-wait">We could not load your room. Please check your internet.</section>
        ) : (
          opening
        )}
      </Suspense>
      {layout === null && !isDemo() && <p className="sub hint">This is an example room. Set up yours, and the live signals show in your own room.</p>}
      <a className={layout === null && !isDemo() ? "btn primary big" : "btn"} href="#setup">
        <Icon name="room" /> {layout ? "Change your room" : "Set up your room"}
      </a>
    </div>
  );
}

export function Room({ home }: { home: HomeData }) {
  const { live, offline, doorAt } = home;
  const door = offline ? null : live?.doorway;
  return (
    <>
      <div className="col col-big">
        <RoomNow home={home} />
      </div>
      <div className="col">
        {live && !offline && !live.armed && !live.learning && (
          <a className="card banner tone-warn" href="#family">
            <Icon name="alert" size={28} />
            <span>
              <b className="banner-title">Guard is off</b>
              <br />
              <span className="sub">Movement is only saved. Nobody is asked and the buzzer stays quiet. Tap to turn it on.</span>
            </span>
          </a>
        )}
        <LiveGraph home={home} />
        <Meter
          name="Door sensor (ultrasonic)"
          icon="room"
          tone={door === "crossed" ? "move" : door ? "quiet" : "warn"}
          text={door === "crossed" ? "Something is in the doorway now" : door ? `Nobody in the doorway${doorAt ? `. Last crossed at ${new Date(doorAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" })}` : ""}` : "Getting ready"}
        />
        <TryIt home={home} />
        <LinkMeter name="WiFi from our sender" link={offline ? undefined : live?.links.A} like={live?.like} extra={!!live?.links.R?.ok && !offline} />
        <LinkMeter name="WiFi from the home router" link={offline ? undefined : live?.links.R} like={live?.like} />
        <p className="sub hint">1× means like the empty room. At the small mark (3×) or more, something moved.</p>
      </div>
    </>
  );
}
