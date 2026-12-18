// Turns the live data into what the status card shows: icon, words and colour.
// Every status has its own icon and title, so colour is never the only signal.

import type { IconName } from "./components/Icon";
import type { HomeData } from "./data/hooks";

export type Tone = "quiet" | "warn" | "move";

export interface Status {
  tone: Tone;
  icon: IconName;
  title: string;
  detail: string;
}

export function statusOf({ live, offline, alert }: HomeData): Status {
  if (offline)
    return {
      tone: "warn",
      icon: "wifiOff",
      title: "Device offline",
      detail: "No update from home for 15 seconds. Check the power and WiFi at home.",
    };
  if (!live)
    return { tone: "warn", icon: "checking", title: "Connecting…", detail: "Waiting for the first update from home." };

  const guardOff = live.armed ? "" : " Guard is off, so nobody will be asked.";
  switch (live.state) {
    case "quiet":
      return { tone: "quiet", icon: "check", title: "All quiet", detail: "No movement in the empty home." + guardOff };
    case "checking":
      return { tone: "warn", icon: "checking", title: "Checking movement", detail: "Something changed. Watching for a few seconds." + guardOff };
    case "movement":
      return {
        tone: "move",
        icon: "alert",
        title: "Movement at home",
        detail: alert?.status === "waiting" ? "Asking your family: is it one of you?" : "Something is moving at home." + guardOff,
      };
  }
}
