// Simple line icons (24×24). Always shown next to text, never alone, so status
// never depends on colour only. No icon shows a person.

const paths = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  checking: "M6 12h.01M12 12h.01M18 12h.01", // three dots
  alert: "M12 3.5 22 20.5H2zM12 10v4.5M12 17.4v.01",
  wifi: "M3 9a13 13 0 0 1 18 0M6.5 12.5a8 8 0 0 1 11 0M10 16a3 3 0 0 1 4 0M12 19.5v.01",
  wifiOff: "M3 3l18 18M6.5 12.5a8 8 0 0 1 4-2M10 16a3 3 0 0 1 4 0M12 19.5v.01M3 9a13 13 0 0 1 5-3M14 5.2A13 13 0 0 1 21 9",
  shield: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM8.5 12l2.5 2.5 4.5-5",
  shieldOff: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 9l6 6M15 9l-6 6",
  play: "M8 5v14l11-7z",
  pause: "M8 5v14M16 5v14",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5",
  room: "M4 4h16v16H4zM4 12h7M15 4v6",
  history: "M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4",
  phone: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2",
  flow: "M4 5h6v4H4zM14 15h6v4h-6zM7 9v4h10v2",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  fan: "M12 12c0-4 1-8 4-8s3 5-4 8zM12 12c3.500 2 6.500 5 5 7.500s-6-.500-5-7.500zM12 12c-3.500 2-7.500 3-9 .500s3-5.500 9-.500z",
  waves: "M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <path d={paths[name]} fill={name === "play" ? "currentColor" : "none"} />
    </svg>
  );
}
