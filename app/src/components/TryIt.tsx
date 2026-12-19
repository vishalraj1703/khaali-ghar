// Test button: what happens when something moves.

import * as api from "../data/api";
import type { HomeData } from "../data/hooks";
import { isDemo } from "../data/mode";
import { Icon } from "./Icon";

export function TryIt({ home: { live, offline } }: { home: HomeData }) {
  const busy = !live || offline || live.state !== "quiet";
  return (
    <>
      <div className="try">
        <button className="btn" onClick={() => api.simulateMovement().catch(() => {})} disabled={busy}>
          <Icon name="waves" /> Simulate movement
        </button>
      </div>
      <p className="sub hint">{isDemo() ? "Plays a real recording of our door test, unchanged. The part inside the room repeats until you answer." : "A test: pretends that something moved at home."}</p>
    </>
  );
}
