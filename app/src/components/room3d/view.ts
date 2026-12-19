// Turns the live data into what the room shows. Used by both the 3D room and the flat plan.
// Honest by design: there is no position in here, because the boards do not know it. `figure` only says that a
// walking figure may be drawn; the screen always calls it a drawing.

import type { Live } from "../../data/types";

export type Tone = "quiet" | "warn" | "move" | "learn" | "off";

export interface LinkView {
  tone: Tone; // "off" = this sender is not heard
  strength: number; // 0 calm .. 1 very disturbed
}

export interface RoomView {
  title: string;
  words: string; // the whole picture in words, for screen readers
  tone: Tone; // colour of the whole room
  strength: number;
  A: LinkView;
  R: LinkView;
  beam: "clear" | "crossed" | "off";
  learning: boolean;
  alarm: boolean;
  figure: boolean; // something moves right now, or crossed the doorway
  offline: boolean;
}

// Level 1 = like the empty room, 3 = movement, about 20 = very strong. Log scale, so 3 and 15 both read well.
const strengthOf = (level: number) => Math.min(1, Math.max(0, Math.log(Math.max(level, 1)) / Math.log(20)));

function linkView(live: Live, link: Live["links"]["A"]): LinkView {
  if (!link?.ok) return { tone: "off", strength: 0 };
  if (live.learning) return { tone: "learn", strength: 0 };
  const strength = strengthOf(link.level);
  if (live.state === "checking") return { tone: "warn", strength: Math.max(0.15, strength) };
  return { tone: link.level >= 3 && live.like !== "fan" ? "move" : "quiet", strength };
}

const LINK_WORDS: Record<Tone, string> = { off: "not heard", learn: "being learned", quiet: "calm", warn: "disturbed", move: "disturbed" };
const BEAM_WORDS = { clear: "Doorway is clear.", crossed: "Doorway was crossed.", off: "Doorway sensor has no reading." };

export function roomView(live: Live | null, offline: boolean, recent: number[]): RoomView {
  if (offline || !live || !live.online) {
    const title = live || offline ? "Device offline" : "Connecting…";
    const none: LinkView = { tone: "off", strength: 0 };
    return {
      title,
      words: `${title}. Nothing is known about the room right now.`,
      tone: "off", strength: 0, A: none, R: none, beam: "off", learning: false, alarm: false, figure: false, offline: true,
    };
  }

  const A = linkView(live, live.links.A);
  const R = linkView(live, live.links.R);
  const alarm = live.alert === "alarm";
  const beam = live.learning ? "off" : (live.doorway ?? "off");
  // Hold the highest of the last seconds, so the room does not flicker with every update.
  const held = Math.max(live.level, ...recent.slice(-3));

  let title = "All quiet";
  let tone: Tone = "quiet";
  let strength = 0;
  if (live.learning) [title, tone] = ["Learning the empty room", "learn"];
  else if (live.state === "movement") [title, tone, strength] = ["Something moved", "move", Math.max(0.3, strengthOf(held))];
  else if (live.state === "checking") [title, tone, strength] = ["Checking", "warn", 0.3];
  else if (live.like === "fan") title = "Looks like a fan";
  if (alarm) [title, tone, strength] = ["Alarm", "move", 1];

  return {
    title,
    words: `${title}. WiFi from Board A to Board B: ${LINK_WORDS[A.tone]}. WiFi from the router to Board B: ${LINK_WORDS[R.tone]}. ${BEAM_WORDS[beam]}`,
    tone, strength, A, R, beam, learning: live.learning, alarm,
    figure: !live.learning && (live.state === "movement" || beam === "crossed"), offline: false,
  };
}
