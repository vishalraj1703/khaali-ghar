// Small card on Home about the current alert: waiting (with countdown) or how it ended.

import type { Alert } from "../data/types";
import { useNow } from "../data/hooks";
import { mmss, secondsUntil } from "../data/time";
import { Icon, type IconName } from "./Icon";

const ended: Record<Exclude<Alert["status"], "waiting">, { tone: string; icon: IconName; text: string }> = {
  family: { tone: "quiet", icon: "check", text: "Your family said it is one of you. No alarm." },
  alarm: { tone: "move", icon: "alert", text: "Alarm: buzzer sounded at home and your neighbour was told." },
  cancelled: { tone: "warn", icon: "shieldOff", text: "Question cancelled. Alerts are paused." },
};

export function AlertBanner({ alert }: { alert: Alert }) {
  const now = useNow(500);

  if (alert.status !== "waiting") {
    const e = ended[alert.status];
    return (
      <section className={`card banner tone-${e.tone}`} aria-live="polite">
        <Icon name={e.icon} size={28} />
        <p>{e.text}</p>
      </section>
    );
  }

  return (
    <section className="card banner tone-move" aria-live="polite">
      <Icon name="alert" size={28} />
      <div>
        <p className="banner-title">Movement at home. Is it one of you?</p>
        <p>
          Answer within <b className="num">{mmss(secondsUntil(alert.deadline, now))}</b>, or the alarm sounds.
        </p>
      </div>
    </section>
  );
}
