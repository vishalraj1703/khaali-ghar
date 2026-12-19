// History: what happened at home, newest first, grouped by day.

import { useState } from "react";
import type { EventKind, HomeEvent } from "../data/types";
import { useEvents } from "../data/hooks";
import { clock, dayLabel } from "../data/time";
import { Icon, type IconName } from "../components/Icon";

const look: Record<EventKind, { icon: IconName; tone: string; alert?: boolean }> = {
  movement: { icon: "waves", tone: "move", alert: true },
  alert_sent: { icon: "phone", tone: "warn", alert: true },
  answered_yes: { icon: "check", tone: "quiet", alert: true },
  answered_no: { icon: "alert", tone: "move", alert: true },
  no_answer: { icon: "history", tone: "warn", alert: true },
  alarm: { icon: "alert", tone: "move", alert: true },
  neighbour_told: { icon: "home", tone: "warn", alert: true },
  armed: { icon: "shield", tone: "quiet" },
  disarmed: { icon: "shieldOff", tone: "warn" },
  family_left: { icon: "phone", tone: "quiet" },
  family_home: { icon: "home", tone: "quiet" },
  offline: { icon: "wifiOff", tone: "warn", alert: true },
  online: { icon: "wifi", tone: "quiet" },
  movement_end: { icon: "check", tone: "quiet", alert: true },
  new_device: { icon: "wifi", tone: "warn" },
  phone_near: { icon: "wifi", tone: "warn" },
  simulated: { icon: "play", tone: "warn", alert: true },
};

export function History() {
  const events = useEvents();
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const shown = onlyAlerts ? events.filter((e) => look[e.kind]?.alert) : events;

  const days: { day: string; list: HomeEvent[] }[] = [];
  for (const e of shown) {
    const day = dayLabel(e.ts);
    if (days.at(-1)?.day !== day) days.push({ day, list: [] });
    days.at(-1)!.list.push(e);
  }

  return (
    <div className="col col-text">
      <div className="choice two" role="group" aria-label="What to show">
        <button aria-pressed={!onlyAlerts} onClick={() => setOnlyAlerts(false)}>
          Everything
        </button>
        <button aria-pressed={onlyAlerts} onClick={() => setOnlyAlerts(true)}>
          Only alerts
        </button>
      </div>
      {days.length === 0 && <section className="card sub center">Nothing has happened yet.</section>}
      {days.map(({ day, list }) => (
        <section className="card" key={day}>
          <h2>{day}</h2>
          <ol className="events">
            {list.map((e) => (
              <li key={e.id} className={`tone-${look[e.kind]?.tone ?? "warn"}`}>
                <Icon name={look[e.kind]?.icon ?? "history"} size={22} />
                <span>
                  {e.text}
                  {e.kind === "alert_sent" && (
                    <a className="block report-link" href={`#report/${e.id}`}>
                      Open Police Report
                    </a>
                  )}
                </span>
                <time className="num sub" dateTime={e.ts}>
                  {clock(e.ts)}
                </time>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <p className="sub hint">History is deleted after 30 days.</p>
    </div>
  );
}
