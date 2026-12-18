// Sign-in screen. A placeholder until AWS Cognito is connected: the app shows when a
// home is empty, so real data must only ever be shown to a signed-in family.

import { devSignIn, openDemo } from "../data/mode";
import { Icon } from "../components/Icon";

export function Login() {
  return (
    <main className="login">
      <div className="brand">
        <Icon name="home" size={44} />
        <h1>Khaali Ghar</h1>
        <p>Guards your empty home. No camera, no microphone.</p>
      </div>

      <section className="card">
        <h2>Family sign-in</h2>
        <p className="sub">Only your family will be able to see your home. Sign-in is coming soon.</p>
        <button className="btn" disabled>
          <Icon name="lock" /> Sign in (coming soon)
        </button>
      </section>

      <button className="btn primary big" onClick={openDemo}>
        <Icon name="play" /> Open the demo
      </button>
      <p className="sub center">The demo plays recorded data. It does not show a real home.</p>

      {import.meta.env.DEV && (
        <button className="btn" onClick={devSignIn}>
          Developer only: skip sign-in
        </button>
      )}
    </main>
  );
}
