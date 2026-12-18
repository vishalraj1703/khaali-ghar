// Home: big status card, device online/offline, guard switch, "Simulate movement".

import { useState } from "react";
import * as api from "../data/api";
import type { HomeData } from "../data/hooks";
import { isDemo, isSignedIn, setDemo, signOut } from "../data/mode";
import { statusOf } from "../status";
import { clock } from "../data/time";
import { Icon } from "../components/Icon";
import { Switch } from "../components/Switch";
import { Start } from "../components/Start";
import { AlertBanner } from "../components/AlertBanner";

export function Home({ home }: { home: HomeData }) {
  const { live, offline, alert } = home;
  const status = statusOf(home);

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
      <section className={`card status tone-${status.tone}`} aria-live="polite">
        <span className="status-icon">
          <Icon name={status.icon} size={36} />
        </span>
        <div>
          <h2 className="status-title">{status.title}</h2>
          <p className="status-detail">{status.detail}</p>
        </div>
      </section>

      {alert && <AlertBanner alert={alert} />}
      {!isDemo() && <Start online={!!live && !offline} />}

      <section className="card row">
        <span className={`row-icon tone-${live && !offline ? "quiet" : "warn"}`}>
          <Icon name={offline ? "wifiOff" : "wifi"} />
        </span>
        <div className="row-text">
          <b>{offline ? "Device offline" : live ? "Device online" : "Connecting…"}</b>
          <span className="sub">{live ? `Last update ${clock(live.ts)}` : "No update yet"}</span>
        </div>
      </section>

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
      <p className="sub hint">For the demo: pretends that something moved at home.</p>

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
    </>
  );
}
