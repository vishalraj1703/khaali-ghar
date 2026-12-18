// Small helpers for the ISO times used in the data format.

const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, "0");

// ISO time with the phone's own offset, e.g. "2026-12-18T21:42:05+05:30".
export function isoAt(ms: number): string {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset(); // minutes ahead of UTC
  const sign = off >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  );
}

export const isoNow = () => isoAt(Date.now());

// "21:42"
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// "Today", "Yesterday" or "Mon 15 Dec"
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

// Whole seconds from `now` until an ISO time, never below 0. Used for the alert countdown.
export const secondsUntil = (iso: string, now: number) =>
  Math.max(0, Math.ceil((Date.parse(iso) - now) / 1000));

// 95 seconds -> "1:35"
export const mmss = (s: number) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
