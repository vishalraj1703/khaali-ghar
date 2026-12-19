// Demo data source. It behaves like the real home, using levels recorded in our
// 17 Dec test (web/replay.json): the empty room for quiet times, walking for movement.
// Made-up names only. Same functions as aws.ts (see DataSource in types.ts).

import type { Alert, DataSource, Family, HomeEvent, Live, Report, State } from "./types";
import { isoAt, isoNow } from "./time";
import recording from "./recording.json"; // { empty, walking, fan: number[] }, 1 per second, 1 = empty room

const ASK_MS = 2 * 60_000; // family has 2 minutes to answer
const CHECK_MS = 3_000; // "checking" lasts 3 seconds before it counts as movement
const AFTER_ANSWER_MS = 15_000; // movement fades out this long after an answer
const NEIGHBOUR = "Sharma Aunty (next door)";

// ---- state of the pretend home ----
let phase: State = "quiet";
let phaseEndsAt = 0; // when "checking" turns into movement, or movement fades out (0 = keeps going)
let armed = true;
let automatic = true;
let pausedUntil = 0; // "Expecting someone" pause
let alert: Alert | null = null;
let learningUntil = 0; // the demo learns for a few seconds only
let fanUntil = 0; // "Simulate a fan"
let step = 0;
let distanceCm: number | null = null;
let lastLive: Live = makeLive();

const liveListeners = new Set<(l: Live) => void>();
const alertListeners = new Set<(a: Alert | null) => void>();
const events: HomeEvent[] = sampleHistory(); // newest first
let nextId = 1;

function addEvent(kind: HomeEvent["kind"], text: string, id = `e${nextId++}`) {
  events.unshift({ id, ts: isoNow(), kind, text });
}

function setAlert(a: Alert | null) {
  alert = a;
  alertListeners.forEach((f) => f(alert));
}

// A finished alert stays on screen for a few seconds, then goes away.
function finishAlert(status: Alert["status"]) {
  if (!alert) return;
  const id = alert.id;
  setAlert({ ...alert, status });
  const seen = status === "alarm" ? 60_000 : 8_000; // an alarm can still be stopped with "It was us"
  setTimeout(() => alert?.id === id && alert.status === status && setAlert(null), seen);
}

function soundAlarm() {
  addEvent("alarm", "Buzzer sounded at home");
  addEvent("neighbour_told", `Message sent to ${NEIGHBOUR}`);
  finishAlert("alarm");
  phaseEndsAt = Date.now() + AFTER_ANSWER_MS;
}

function startMovement() {
  phase = "movement";
  addEvent("movement", "Movement at home");
  if (!armed) {
    phaseEndsAt = Date.now() + AFTER_ANSWER_MS; // nobody is asked, it just fades out
    return;
  }
  phaseEndsAt = 0; // keeps going until someone answers
  const now = Date.now();
  const text = "Someone came in and no family phone is here. Is it one of you?";
  addEvent("alert_sent", text, `a${now}`);
  setAlert({ id: `a${now}`, text, startedAt: isoAt(now), deadline: isoAt(now + ASK_MS), status: "waiting" });
}

// ---- the once-a-second heartbeat ----
function pick(list: number[], min: number, max: number) {
  const v = list[step % list.length];
  return Math.min(max, Math.max(min, v));
}

function makeLive(): Live {
  const level =
    phase === "quiet" && Date.now() < fanUntil
      ? pick(recording.fan, 0, 9)
      : phase === "quiet"
      ? pick(recording.empty, 0, 1.8)
      : phase === "checking"
        ? pick(recording.walking, 1.5, 2.5)
        : pick(recording.walking, 3, 8);
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    deviceId: "home-1",
    ts: isoNow(),
    online: true,
    armed,
    state: phase,
    like: phase !== "quiet" ? "person" : Date.now() < fanUntil ? "fan" : "none",
    level: round(level),
    links: {
      A: { ok: true, level: round(level) },
      R: { ok: true, level: round(level * (0.8 + Math.random() * 0.4)) }, // router line reacts a bit differently
    },
    distanceCm,
    mode: armed ? "away" : "home",
    setMode: automatic ? "auto" : armed ? "away" : "home",
    learning: Date.now() < learningUntil,
    doorway: Date.now() < learningUntil ? null : phase === "checking" || (phase === "movement" && phaseEndsAt && Date.now() > phaseEndsAt - 5_000) ? "crossed" : "clear", // comes in, and goes out
    alert: alert?.status === "waiting" ? "asking" : alert?.status === "alarm" ? "alarm" : "none",
    familyHome: false, // everyone is away in the demo
  };
}

function tick() {
  const now = Date.now();
  step++;
  if (pausedUntil && now >= pausedUntil) {
    pausedUntil = 0;
    armed = true;
    addEvent("armed", "Alerts are back on");
  }
  if (phase === "checking" && now >= phaseEndsAt) startMovement();
  else if (phase === "movement" && phaseEndsAt && now >= phaseEndsAt) {
    phase = "quiet";
    phaseEndsAt = 0;
    const from = events.find((e) => e.kind === "movement");
    const s = from ? Math.round((now - Date.parse(from.ts)) / 1000) : 0;
    addEvent("movement_end", `Movement stopped. It lasted ${s < 90 ? `${s} seconds` : `${Math.round(s / 60)} minutes`}`);
  }
  if (alert?.status === "waiting" && now >= Date.parse(alert.deadline)) {
    addEvent("no_answer", "No answer within 2 minutes");
    soundAlarm();
  }
  // Distance sensor: something in front of it now and then while there is movement.
  if (phase === "movement" && Math.random() < 0.8) {
    const prev = distanceCm ?? 150 + Math.random() * 150;
    distanceCm = Math.round(Math.min(380, Math.max(40, prev + (Math.random() - 0.5) * 40)));
  } else distanceCm = null;

  lastLive = makeLive();
  liveListeners.forEach((f) => f(lastLive));
}

let timer: ReturnType<typeof setInterval> | undefined;
const start = () => (timer ??= setInterval(tick, 1_000));

// ---- the functions every data source provides ----
export const mock: DataSource = {
  subscribeLive(onLive) {
    start();
    liveListeners.add(onLive);
    onLive(lastLive); // show something straight away
    return () => liveListeners.delete(onLive);
  },

  async getEvents() {
    return [...events];
  },

  async getActiveAlert() {
    return alert;
  },

  subscribeAlerts(onAlert) {
    start();
    alertListeners.add(onAlert);
    onAlert(alert);
    return () => alertListeners.delete(onAlert);
  },

  async answerAlert(id, answer) {
    if (alert?.id !== id) return;
    if (alert.status === "alarm" && answer === "yes") {
      addEvent("answered_yes", "Family said: it was us. Alarm stopped.");
      finishAlert("family");
    }
    if (alert.status !== "waiting") return;
    if (answer === "yes") {
      addEvent("answered_yes", "Family said: it is one of us. No alarm.");
      finishAlert("family");
      phaseEndsAt = Date.now() + AFTER_ANSWER_MS;
    } else {
      addEvent("answered_no", "Family said: it is not one of us");
      soundAlarm();
    }
  },

  async setArmed(on) {
    armed = on;
    automatic = false;
    pausedUntil = 0;
    addEvent(on ? "armed" : "disarmed", on ? "Guard turned on" : "Guard turned off");
    if (!on && alert?.status === "waiting") {
      finishAlert("cancelled");
      phaseEndsAt = Date.now() + AFTER_ANSWER_MS;
    }
  },

  async setAutomatic() {
    automatic = true;
    if (armed) return;
    armed = true; // everyone is away in the demo
    addEvent("armed", "Guard is automatic again: everyone is away, so it is on");
  },

  async expectSomeone(minutes) {
    armed = false;
    pausedUntil = Date.now() + minutes * 60_000;
    addEvent("disarmed", `Alerts paused for ${minutes} minutes: expecting someone`);
    if (alert?.status === "waiting") {
      finishAlert("cancelled");
      phaseEndsAt = Date.now() + AFTER_ANSWER_MS;
    }
  },

  async simulateMovement() {
    if (phase !== "quiet" || Date.now() < learningUntil) return; // already moving, or learning
    addEvent("simulated", "Test movement started from the app");
    phase = "checking";
    phaseEndsAt = Date.now() + CHECK_MS;
    tick(); // show "checking" at once
  },

  async simulateFan() {
    if (phase === "quiet" && Date.now() >= learningUntil) fanUntil = Date.now() + 25_000;
    tick();
  },

  async getFamily(): Promise<Family> {
    const twoDaysAgo = isoAt(Date.now() - 2 * 86_400_000);
    return {
      people: [
        { name: "Papa", home: false, lastSeen: twoDaysAgo },
        { name: "Mummy", home: false, lastSeen: twoDaysAgo },
        { name: "Riya", home: false, lastSeen: isoAt(Date.now() - 86_400_000) },
        { name: "Kabir", home: false, lastSeen: twoDaysAgo },
      ],
      neighbour: NEIGHBOUR,
      devices: { devices: 7, unknown: 0 },
    };
  },

  async learnDevices() {},

  async getLayout() {
    return JSON.parse(localStorage.getItem("kg-demo-room") ?? "null");
  },

  async saveLayout(layout) {
    localStorage.setItem("kg-demo-room", JSON.stringify(layout));
  },

  async learnRoom() {
    if (phase === "quiet") learningUntil = Date.now() + 10_000;
  },

  // The same steps as cloud/src/home.py: each fingerprint is made from the event and the fingerprint before it.
  async getReport(id): Promise<Report> {
    const list = [...events].reverse();
    const at = list.findIndex((e) => e.id === id);
    if (at < 0) throw new Error("no such alert");
    const next = list.findIndex((e, i) => i > at && e.kind === "alert_sent");
    const t = Date.parse(list[at].ts);
    const mine = list.filter((e, i) => Date.parse(e.ts) >= t - 60_000 && Date.parse(e.ts) < t + 30 * 60_000 && (next < 0 || i < next));
    let fingerprint = "start";
    for (const e of mine) {
      const bytes = new TextEncoder().encode(JSON.stringify({ ...e, prev: fingerprint }));
      const hash = crypto.subtle ? new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)) : new Uint8Array(32);
      fingerprint = [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return { id, why: "door", family: "none", fingerprint, events: mine, record: { ok: true, problem: null, locked: mine.length, total: mine.length, checkedAt: isoNow() } };
  },
};

// A few past days, so History is not empty in the demo.
function sampleHistory(): HomeEvent[] {
  const at = (daysAgo: number, h: number, m: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(h, m, 0, 0);
    return isoAt(d.getTime());
  };
  const list: Omit<HomeEvent, "id">[] = [
    { ts: at(2, 6, 10), kind: "family_left", text: "Everyone has left home" },
    { ts: at(2, 6, 11), kind: "armed", text: "Guard turned on" },
    { ts: at(1, 14, 22), kind: "movement", text: "Movement at home" },
    { ts: at(1, 14, 22), kind: "alert_sent", text: "Asked the family: Is it one of you?" },
    { ts: at(1, 14, 23), kind: "answered_yes", text: "Riya said: it is one of us (watering plants)" },
    { ts: at(1, 14, 41), kind: "family_left", text: "Riya left home" },
    { ts: at(1, 23, 5), kind: "offline", text: "Home device went offline (power cut)" },
    { ts: at(1, 23, 9), kind: "online", text: "Home device is back online" },
  ];
  return list.map((e, i) => ({ ...e, id: `s${i}` })).reverse();
}
