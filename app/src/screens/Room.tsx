// Room: the live 3D room. We know THAT something moved, never who or where.

import { lazy, Suspense } from "react";
import { useLayout, useWide, type HomeData } from "../data/hooks";
import { isDemo } from "../data/mode";
import { EXAMPLE } from "../components/room3d/layout";
import { Icon } from "../components/Icon";
import { LiveGraph } from "../components/LiveGraph";
import { LinkMeter, Meter } from "../components/LinkMeter";

const Room3D = lazy(() => import("../components/room3d/Room3D")); // big, so it loads only when needed

// The 3D room with its button. Also on Home when the screen is wide.
export function RoomNow({ home }: { home: HomeData }) {
  const { live, offline, recent } = home;
  const { layout, failed } = useLayout();
  const room = layout ?? (isDemo() ? EXAMPLE : null); // never show somebody else's room as your home
  const opening = <section className="card room-wait">Opening the room…</section>;
  return (
    <div className="room-now">
      <Suspense fallback={opening}>
        {room ? (
          <Room3D layout={room} live={live} offline={offline} recent={recent} />
        ) : failed ? (
          <section className="card room-wait">We could not load your room. Please check your internet.</section>
        ) : layout === null ? (
          <section className="card room-wait">Arrange your room once, and you can watch it live here in 3D.</section>
        ) : (
          opening
        )}
      </Suspense>
      <a className={layout === null && !isDemo() ? "btn primary big" : "btn"} href="#setup">
        <Icon name="room" /> {layout ? "Change your room" : "Set up your room"}
      </a>
    </div>
  );
}

export function Room({ home }: { home: HomeData }) {
  const { live, offline } = home;
  const wide = useWide();
  const door = offline ? null : live?.doorway;
  return (
    <>
      <div className="col col-big">
        <RoomNow home={home} />
      </div>
      <div className="col">
        {wide && <LiveGraph recent={home.recent} off={!live || offline} />}
        <LinkMeter name="WiFi from our sender" link={offline ? undefined : live?.links.A} />
        <LinkMeter name="WiFi from the home router" link={offline ? undefined : live?.links.R} />
        <Meter
          name="Doorway sensor"
          icon="room"
          tone={door === "crossed" ? "move" : door ? "quiet" : "warn"}
          text={door === "crossed" ? "Something crossed the doorway" : door ? "Nobody in the doorway" : "Getting ready"}
        />
        <p className="sub hint">1× means like the empty room. At the small mark (3×) or more, something moved.</p>
      </div>
    </>
  );
}
