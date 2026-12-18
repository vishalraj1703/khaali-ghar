import { Icon } from "./Icon";

// Shown at the top of every screen while the demo is on.
export function DemoBanner() {
  return (
    <div className="demo-banner" role="note">
      <Icon name="play" size={18} />
      <span>Demo: recorded data</span>
    </div>
  );
}
