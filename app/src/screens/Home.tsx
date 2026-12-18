// Home: big status card, device online/offline, guard switch, "Simulate movement".

import { useState } from "react";
import * as api from "../data/api";
import { useWide, type HomeData } from "../data/hooks";
import { isDemo, isSignedIn, setDemo, signOut } from "../data/mode";
import { statusOf } from "../status";
import { clock } from "../data/time";
import { Icon } from "../components/Icon";
import { Switch } from "../components/Switch";
import { HouseSignal } from "../components/HouseSignal";
import { LiveGraph } from "../components/LiveGraph";
import { RoomNow } from "./Room";
import { Start } from "../components/Start";
import { AlertBanner } from "../components/AlertBanner";

export function Home({ home }: { home: HomeData }) {
  const { live, offline, alert } = home;
  const status = statusOf(home);
  const wide = useWide();

  // The guard switch follows the home device. While we wait for it to confirm, say so.
  const armed = live?.armed ?? false;
  const [wantArmed, setWantArmed] = useState<boolean | null>(null);
  const [lastArmed, setLastArmed] = useState(armed);
  if (armed !== lastArmed) {
    // The device changed: our request is done (React allows setting state here).
    setLastArmed(armed);
    setWantArmed(null);
  }

  const changeGuard = (on: boolean) => {
    setWantArmed(on);
    api.setArmed(on).catch(() => setWantArmed(null)); // not sent: show the real state again
  };

  return (
    <>
      <div className="col">
        <section className={`card hero tone-${status.tone}`}>
          <HouseSignal moving={!!live && !offline && live.state !== "quiet"} strength={live ? Math.min(1, live.level / 8) : 0} off={!live || offline} />
          <div className="hero-words" aria-live="polite">
            <h2 className="hero-title" key={status.title}>
              <Icon name={status.icon} size={26} /> {status.title}
            </h2>
            <p>{status.detail}</p>
            <p className="sub">{offline ? "Device offline" : live ? `Device online, ${clock(live.ts)}` : "No update yet"}</p>
          </div>
        </section>
        {alert && <AlertBanner alert={alert} />}
        {!isDemo() && <Start online={!!live && !offline} />}
        <LiveGraph recent={home.recent} off={!live || offline} />
      </div>

      <div className="col">
      {wide && <RoomNow home={home} />}
      <section className="card row">
        <span className={`row-icon tone-${armed ? "quiet" : "warn"}`}>
          <Icon name={armed ? "shield" : "shieldOff"} />
        </span>
        <div className="row-text">
          <b>{live ? `Guard ${armed ? "ON" : "OFF"}` : "Guard"}</b>
          <span className="sub">
            {!live
              ? "Shown once home is online."
              : wantArmed !== null
              ? `Turning ${wantArmed ? "on" : "off"}…`
              : armed
                ? live.setMode === "auto"
                  ? "Automatic: everyone is away. We ask if anything moves."
                  : "We ask your family if anything moves."
                : "Nobody is asked if something moves."}
          </span>
        </div>
        <Switch label="Guard" on={wantArmed ?? armed} onChange={changeGuard} disabled={!live || offline} />
      </section>

      {live && !offline && live.setMode && live.setMode !== "auto" && (
        <button className="btn" onClick={() => api.setAutomatic().catch(() => {})}>
          <Icon name="phone" /> Automatic: guard when everyone leaves
        </button>
      )}

      <button
        className="btn big"
        onClick={() => api.simulateMovement().catch(() => {})}
        disabled={!live || offline || live.state !== "quiet"}
      >
        <Icon name="waves" /> Simulate movement
      </button>
      <p className="sub hint">A test: pretends that something moved at home.</p>

      <section className="card row">
        <span className="row-icon">
          <Icon name="play" />
        </span>
        <div className="row-text">
          <b>Demo mode</b>
          <span className="sub">{isDemo() ? "Showing recorded data." : "Showing your real home."}</span>
        </div>
        <Switch label="Demo mode" on={isDemo()} onChange={setDemo} />
      </section>
      {isSignedIn() && (
        <button className="btn" onClick={signOut}>
          <Icon name="lock" /> Sign out
        </button>
      )}
      </div>
    </>
  );
}
