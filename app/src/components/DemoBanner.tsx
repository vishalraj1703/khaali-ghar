import { isSignedIn, setDemo } from "../data/mode";
import { Icon } from "./Icon";

// Shown at the top of every screen while the demo is on, with the way out of it.
export function DemoBanner() {
  return (
    <>
      <span className="demo" role="note">
        <Icon name="play" size={14} /> <span>Demo<span className="demo-more">: recorded data</span></span>
      </span>
      <button className="demo-exit" onClick={() => setDemo(false)}>
        {isSignedIn() ? "Show my home" : "Exit demo"}
      </button>
    </>
  );
}
