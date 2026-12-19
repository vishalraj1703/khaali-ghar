// The data format shared by the boards, AWS, Telegram and this app.
// Do not rename anything here without telling the whole team.

import type { Layout } from "../components/room3d/layout";

export type State = "quiet" | "checking" | "movement";
export type Like = "person" | "fan" | "none"; // what the WiFi signal looks like: slow changes, fast steady changes, or neither
export type Mode = "away" | "home" | "night"; // who is home; only "home" never asks

// Sent by the home device about once a second.
export interface Live {
  deviceId: string; // "home-1"
  ts: string; // ISO time, e.g. "2026-12-18T21:42:05+05:30"
  online: boolean;
  armed: boolean; // guard ON or OFF
  state: State;
  like?: Like; // missing from boards with an older program
  phone?: boolean; // a phone in use was heard close to the board; only a clue, and it can be your own
  level: number; // movement compared with the empty room: 1 = like empty, 3+ = movement
  links: {
    // the WiFi lines; a line is missing if that sender is off
    A?: { ok: boolean; level: number }; // Board A to Board B
    R?: { ok: boolean; level: number }; // home router to Board B
  };
  distanceCm: number | null; // raw sensor value, only for our own tests: not reliable on clothes, so do not show it
  mode: Mode;
  setMode?: Mode | "auto"; // what the family chose; "auto" = follows the family phones
  learning: boolean; // learning what the empty room looks like, about 15 s
  doorway: "clear" | "crossed" | null; // the sensor across the door; null while learning
  alert: "none" | "asking" | "alarm";
  familyHome?: boolean | null; // is a family phone on the home WiFi; null = not known yet
}

export type EventKind =
  | "movement"
  | "alert_sent"
  | "answered_yes"
  | "answered_no"
  | "no_answer"
  | "alarm"
  | "neighbour_told"
  | "armed"
  | "disarmed"
  | "family_left"
  | "family_home"
  | "offline"
  | "online"
  | "simulated"
  | "movement_end"
  | "new_device"
  | "phone_near";

export interface HomeEvent {
  id: string;
  ts: string;
  kind: EventKind;
  text: string;
  alertId?: string; // the question this belongs to; same as `id` for "alert_sent"
}

// One second of an incident, to play it again.
export type Frame = Pick<Live, "ts" | "state" | "like" | "phone" | "level" | "links" | "doorway" | "alert">;

// One alert with everything around it, and the check of its record.
export interface Report {
  id: string;
  why: "door" | "movement" | "check";
  family: "none" | "home" | "not known"; // family phones at that moment
  fingerprint: string;
  events: HomeEvent[]; // oldest first
  replay?: Frame[]; // the signals second by second, oldest first; empty if they were not saved
  record: { ok: boolean; problem: string | null; locked: number; total: number; checkedAt: string };
}

export interface Alert {
  id: string;
  startedAt: string;
  deadline: string; // 2 minutes after startedAt when away, 1 minute at night: always use this
  status: "waiting" | "family" | "alarm" | "cancelled";
  text?: string; // the question
}

export interface Person {
  name: string;
  home: boolean;
  lastSeen: string | null;
}

export interface Family {
  people: Person[];
  neighbour: string;
  devices?: { devices?: number; unknown?: number }; // on the home WiFi; unknown -1 = not set up yet
}

// Every data source (mock.ts and aws.ts) must provide exactly these functions.
export interface DataSource {
  subscribeLive(onLive: (l: Live) => void): () => void; // returns unsubscribe
  getEvents(): Promise<HomeEvent[]>;
  getActiveAlert(): Promise<Alert | null>;
  subscribeAlerts(onAlert: (a: Alert | null) => void): () => void;
  answerAlert(id: string, answer: "yes" | "no"): Promise<void>;
  setArmed(on: boolean): Promise<void>;
  setAutomatic(): Promise<void>; // guard on when all family phones leave, off when one is back
  expectSomeone(minutes: number): Promise<void>;
  simulateMovement(): Promise<void>;
  simulateFan?(): Promise<void>; // demo only: a real home has a real fan
  getFamily(): Promise<Family>;
  getReport(alertId: string): Promise<Report>;
  learnDevices(): Promise<void>; // everything on the home WiFi now is ours
  getLayout(): Promise<Layout | null>; // how the family arranged the picture of the room; null = not yet
  saveLayout(layout: Layout): Promise<void>;
  learnRoom(): Promise<void>; // a minute to leave, then Board B learns the empty room
}
