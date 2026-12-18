import { Icon } from "./Icon";

// Shown at the top of every screen while the demo is on.
export function DemoBanner() {
  return (
    <span className="demo" role="note">
      <Icon name="play" size={14} /> Demo: recorded data
    </span>
  );
}
