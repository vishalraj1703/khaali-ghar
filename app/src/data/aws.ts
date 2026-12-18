// The real home, through AWS. Asks for the newest status once a second while the app is on screen.

import type { Alert, DataSource, Family, Live, Person } from "./types";
import { config } from "./config";
import { getToken } from "./auth";

interface HomeState {
  live: Live | null;
  alert: Alert | null;
  people: Person[];
  neighbour: boolean;
  devices: Family["devices"];
}

async function call<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(config!.api + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`AWS said ${res.status}`);
  return res.json();
}

const liveListeners = new Set<(l: Live) => void>();
const alertListeners = new Set<(a: Alert | null) => void>();
let last: HomeState | null = null;
let alertNow: Alert | null = null;
let running = false;
const endedAt = new Map<string, number>(); // when this phone saw an alert end

// A good ending goes away after 20 seconds; an alarm stays until it is answered or old.
function visible(a: Alert | null): Alert | null {
  if (!a || a.status === "waiting" || a.status === "alarm") return a;
  const was = alertNow?.id === a.id ? alertNow.status : null;
  if (!endedAt.has(a.id)) endedAt.set(a.id, was ? Date.now() : 0);
  return Date.now() - endedAt.get(a.id)! < 20_000 ? a : null;
}

async function poll() {
  if (document.hidden) return;
  const s = await call<HomeState>("/state");
  const isNew = s.live && (s.live.ts !== last?.live?.ts || s.live.online !== last?.live?.online);
  last = s;
  if (isNew) liveListeners.forEach((f) => f(s.live!));
  const a = visible(s.alert);
  if (a?.id !== alertNow?.id || a?.status !== alertNow?.status) {
    alertNow = a;
    alertListeners.forEach((f) => f(a));
  }
}

function start() {
  if (running) return;
  running = true;
  const loop = () =>
    poll()
      .catch(() => {}) // no internet: the app shows "offline" after 15 seconds by itself
      .finally(() => {
        if (liveListeners.size + alertListeners.size) setTimeout(loop, 1_000);
        else running = false;
      });
  loop();
}

const command = async (body: object) => {
  await call("/command", body);
};

export const aws: DataSource = {
  subscribeLive(onLive) {
    liveListeners.add(onLive);
    if (last?.live) onLive(last.live);
    start();
    return () => liveListeners.delete(onLive);
  },
  subscribeAlerts(onAlert) {
    alertListeners.add(onAlert);
    onAlert(alertNow);
    start();
    return () => alertListeners.delete(onAlert);
  },
  getEvents: () => call("/events"),
  getActiveAlert: async () => alertNow,
  answerAlert: async (id, answer) => {
    await call("/answer", { id, answer });
    await poll();
  },
  setArmed: (on) => command({ mode: on ? "away" : "home" }),
  setAutomatic: () => command({ mode: "auto" }),
  expectSomeone: (minutes) => command({ pause: minutes }),
  simulateMovement: () => command({ simulate: true }),
  getReport: (id) => call(`/report/${encodeURIComponent(id)}`),
  learnDevices: () => command({ ours: true }),
  getLayout: () => call("/layout"),
  saveLayout: async (layout) => {
    await call("/layout", layout);
  },
  learnRoom: () => command({ learn: true }),
  getFamily: async () => {
    const s = last ?? (await call<HomeState>("/state"));
    return { people: s.people, neighbour: s.neighbour ? "Connected on Telegram" : "Not set up yet", devices: s.devices };
  },
};
