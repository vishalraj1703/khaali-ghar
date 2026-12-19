// One WiFi link or the doorway sensor, with a bar that follows the signal.

import type { Like } from "../data/types";
import { Icon, type IconName } from "./Icon";

const full = (level: number) => Math.min(1, Math.max(0.03, Math.log(Math.max(level, 1)) / Math.log(20)));

export function LinkMeter({ name, link, like, extra }: { name: string; link?: { ok: boolean; level: number }; like?: Like; extra?: boolean }) {
  const ok = !!link?.ok;
  const noise = like === "fan"; // fast and steady, for example a fan: the board ignores it
  const moving = ok && !noise && link.level >= (like === "person" ? 2 : 3); // once it looks like a person, less is enough
  return (
    <Meter
      name={name}
      tone={!ok && extra ? "quiet" : !ok ? "warn" : moving ? "move" : "quiet"}
      icon={!ok ? "wifiOff" : moving ? "waves" : "wifi"}
      text={!ok && extra ? "Not in use. The router's WiFi does the sensing" : !ok ? "Not heard right now" : noise ? "Background noise, ignored" : moving ? "Disturbed: something is moving" : "Steady, like an empty room"}
      value={ok ? `${link.level.toFixed(1)}×` : ""}
      fill={ok ? full(link.level) : 0}
      mark={full(3)}
    />
  );
}

interface MeterProps {
  name: string;
  tone: string;
  icon: IconName;
  text: string;
  value?: string;
  fill?: number;
  mark?: number;
}

export function Meter({ name, tone, icon, text, value, fill, mark }: MeterProps) {
  return (
    <section className={`card meter tone-${tone}`}>
      <span className={`row-icon${tone === "move" ? " shake" : ""}`}>
        <Icon name={icon} />
      </span>
      <div className="row-text">
        <b>{name}</b>
        <span className="sub">{text}</span>
      </div>
      {value && <b className="num meter-value">{value}</b>}
      {fill !== undefined && (
        <span className="meter-bar" style={{ "--mark": mark } as React.CSSProperties}>
          <i style={{ transform: `scaleX(${fill})` }} />
        </span>
      )}
    </section>
  );
}
