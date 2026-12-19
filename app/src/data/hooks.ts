// React hooks on top of api.ts. useHome() is called once in App and passed to the screens.

import { useEffect, useState, useSyncExternalStore } from "react";
import * as api from "./api";
import type { Alert, HomeEvent, Like, Live } from "./types";
import type { Layout } from "../components/room3d/layout";
import { isDemo } from "./mode";
import { empty } from "./recording";

const OFFLINE_AFTER_MS = 15_000; // live mode: no update for 15 s = "Device offline"
const GRAPH_SECONDS = 60;

// The demo starts with a minute recorded in the empty room.
const quietMinute = Array.from({ length: GRAPH_SECONDS }, (_, i) => empty[i % empty.length].level);

// What one second of the signal looked like.
export interface Sign {
  like: Like;
  door: boolean; // something was in the doorway
  phone?: boolean; // a phone in use close by
}
export const signOf = (l: Live): Sign => ({ like: l.learning ? "none" : (l.like ?? (l.state === "quiet" ? "none" : "person")), door: l.doorway === "crossed", phone: l.phone === true });

export interface HomeData {
  live: Live | null;
  recent: number[]; // movement level, one per second, last 60 seconds
  signs: Sign[]; // the same seconds as `recent`
  doorAt: string | null; // when the door sensor last saw a crossing, since the app was opened
  offline: boolean;
  alert: Alert | null;
}

// Current time, updated every `ms`. Used for countdowns and the offline check.
export function useNow(ms = 1_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function useHome(): HomeData {
  const [live, setLive] = useState<Live | null>(null);
  const [recent, setRecent] = useState<number[]>(() => (isDemo() ? quietMinute : []));
  const [signs, setSigns] = useState<Sign[]>(() => (isDemo() ? quietMinute.map(() => ({ like: "none", door: false })) : []));
  const [doorAt, setDoorAt] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState(Date.now); // starts when we begin waiting
  const [alert, setAlert] = useState<Alert | null>(null);
  const now = useNow();

  useEffect(
    () =>
      api.subscribeLive((l) => {
        setLive(l);
        setLastUpdate(Date.now());
        if (l.doorway === "crossed") setDoorAt(l.ts);
        setRecent((r) => [...r, l.level].slice(-GRAPH_SECONDS));
        setSigns((s) => [...s, signOf(l)].slice(-GRAPH_SECONDS));
      }),
    [],
  );
  useEffect(() => api.subscribeAlerts(setAlert), []);

  // The demo never looks offline. Live: offline if the device says so or goes silent.
  const offline = !isDemo() && (now - lastUpdate > OFFLINE_AFTER_MS || live?.online === false);
  return { live, recent, signs, doorAt, offline, alert };
}

// The family's room. undefined = still loading, null = not arranged yet.
export function useLayout() {
  const [layout, setLayout] = useState<Layout | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    api.getLayout().then((l) => !gone && setLayout(l), () => !gone && setFailed(true));
    return () => void (gone = true);
  }, []);
  return { layout, failed };
}

// Past events, newest first. Refreshed every few seconds.
export function useEvents(refreshMs = 3_000) {
  const [events, setEvents] = useState<HomeEvent[]>([]);
  useEffect(() => {
    const load = () => api.getEvents().then(setEvents).catch(() => {}); // no internet: keep the old list
    load();
    const t = setInterval(load, refreshMs);
    return () => clearInterval(t);
  }, [refreshMs]);
  return events;
}

// True when the screen is wide enough for two columns (laptop, large tablet).
const wide = matchMedia("(min-width: 1000px)");
export const useWide = () =>
  useSyncExternalStore(
    (f) => {
      wide.addEventListener("change", f);
      return () => wide.removeEventListener("change", f);
    },
    () => wide.matches,
  );
