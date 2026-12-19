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

  if (live.learning)
    return { tone: "quiet", icon: "checking", title: "Learning the empty room", detail: "Keep the room empty for a moment. The guard starts by itself." };

  const guardOff = live.armed ? "" : " Guard is off, so nobody will be asked.";
  switch (live.state) {
    case "quiet":
      return { tone: "quiet", icon: "check", title: "All quiet", detail: (live.like === "fan" ? "The signal looks like a fan: fast and steady. No alarm." : live.mode === "away" ? "No movement in the empty home." : live.mode === "night" ? "Night guard is on. We ask if someone comes in through the door." : "No movement right now.") + guardOff };
    case "checking":
      return { tone: "warn", icon: "checking", title: "Checking movement", detail: (live.doorway === "crossed" ? "Someone crossed the doorway." : "Something changed.") + " Watching for a few seconds." + guardOff };
    case "movement":
      return {
        tone: "move",
        icon: "alert",
        title: live.familyHome === false ? "Unknown movement at home" : "Movement at home",
        detail: alert?.status === "waiting" ? "Asking your family: is it one of you?" : (live.familyHome === false ? "No family phone is at home." : live.familyHome ? "A family phone is at home, so it is probably family." : "Something is moving at home.") + guardOff,
      };
  }
}
