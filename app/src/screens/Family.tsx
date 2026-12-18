// Family: who is home (from the phones on the home WiFi), how the guard works, "Expecting someone", the neighbour.

import { useEffect, useState } from "react";
import * as api from "../data/api";
import type { Family as FamilyData } from "../data/types";
import type { HomeData } from "../data/hooks";
import { clock, dayLabel } from "../data/time";
import { Icon } from "../components/Icon";

const modes = [
  { id: "auto", label: "Automatic", text: "On when all family phones have left. At night it watches the door.", go: () => api.setAutomatic() },
  { id: "away", label: "Always on", text: "Asks whenever something moves.", go: () => api.setArmed(true) },
  { id: "home", label: "Off", text: "Movement is only written to the history.", go: () => api.setArmed(false) },
];

export function Family({ home }: { home: HomeData }) {
  const { live, offline } = home;
  const [family, setFamily] = useState<FamilyData | null>(null);
  const [wish, setWish] = useState<string | null>(null); // asked for, not yet confirmed by the home device
  const [note, setNote] = useState("");
  const ready = !!live && !offline;
  const mode = live?.setMode;

  useEffect(() => {
    const load = () => api.getFamily().then(setFamily).catch(() => {}); // no internet: keep the old list
    load();
    const t = setInterval(load, 5_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 6_000);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (!wish) return;
    const t = setTimeout(() => setWish(null), 6_000); // confirmed by then, or it did not work
    return () => clearTimeout(t);
  }, [wish]);

  const run = async (go: () => Promise<void>, done: string) => {
    setNote("");
    try {
      await go();
      setNote(done);
    } catch {
      setWish(null);
      setNote("That did not go through. Please check your internet and try again.");
    }
  };
  const chosen = wish ?? mode;

  return (
    <>
      <div className="col">
      <section className="card">
        <h2>Who is home</h2>
        {family && family.people.length === 0 && <p className="sub">No family phones are added yet.</p>}
        <ul className="events">
          {family?.people.map((p) => (
            <li key={p.name} className={`tone-${p.home ? "quiet" : "warn"}`}>
              <Icon name={p.home ? "home" : "phone"} size={22} />
              <span>
                <b>{p.name}</b>
                {!p.home && p.lastSeen && (
                  <span className="sub block">
                    Last seen {dayLabel(p.lastSeen)}, {clock(p.lastSeen)}
                  </span>
                )}
              </span>
              <b className="state">{p.home ? "Home" : "Away"}</b>
            </li>
          ))}
        </ul>
        <p className="sub">We only check if a phone is on the home WiFi. We never see where you are.</p>
      </section>

      <section className="card">
        <h2>Guard</h2>
        <div className="choice three" role="group" aria-label="Guard">
          {modes.map((m) => (
            <button
              key={m.id}
              aria-pressed={chosen === m.id}
              disabled={!ready}
              onClick={() => {
                setWish(m.id);
                run(m.go, "");
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="sub">{modes.find((m) => m.id === chosen)?.text ?? "Shown once home is online."}</p>
      </section>

      </div>

      <div className="col">
      <section className="card">
        <h2>Expecting someone?</h2>
        <p className="sub">A guest, the maid or a delivery: we won't ask or sound the buzzer during this time.</p>
        <div className="choice three" role="group" aria-label="Pause alerts">
          {[
            [30, "30 min"],
            [60, "1 hour"],
            [120, "2 hours"],
          ].map(([min, label]) => (
            <button key={min} disabled={!ready} onClick={() => run(() => api.expectSomeone(+min), `OK, no questions until ${clock(new Date(Date.now() + +min * 60_000).toISOString())}.`)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      {family?.devices?.devices !== undefined && (
        <section className="card">
          <h2>Other devices on your WiFi</h2>
          <p>
            {family.devices.unknown === undefined || family.devices.unknown < 0
              ? "Is everything on your WiFi yours now? Then we tell you when a new device joins."
              : family.devices.unknown
                ? `${family.devices.unknown} new ${family.devices.unknown === 1 ? "device" : "devices"} we don't know. Maybe a guest.`
                : "No unknown devices."}
          </p>
          <button className="btn back" disabled={!ready} onClick={() => run(api.learnDevices, "Saved. We tell you when a new device joins.")}>
            These are all ours
          </button>
          <p className="sub">Only information, it never sounds the alarm. A phone that does not join your WiFi is not seen.</p>
        </section>
      )}

      <section className="card row">
        <span className="row-icon">
          <Icon name="home" />
        </span>
        <div className="row-text">
          <b>Trusted neighbour</b>
          <span className="sub">{family?.neighbour || "Not set up yet"}</span>
          <span className="sub">Told only when the alarm is on. They check from outside and never go in.</span>
        </div>
      </section>
      </div>

      {note && (
        <p className="toast" role="status">
          {note}
        </p>
      )}
    </>
  );
}
