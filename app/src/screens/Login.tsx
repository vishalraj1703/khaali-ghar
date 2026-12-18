// Sign-in screen. The app shows when a home is empty, so real data is only ever shown to a
// signed-in family. Accounts are made by the family's admin; nobody can sign up by themselves.

import { useState, type FormEvent } from "react";
import { devSignIn, openDemo, openLive } from "../data/mode";
import { config } from "../data/config";
import { signIn } from "../data/auth";
import { HouseSignal } from "../components/HouseSignal";
import { Icon } from "../components/Icon";

export function Login() {
  const [choose, setChoose] = useState<((p: string) => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    setBusy(true);
    setProblem("");
    try {
      if (choose) await choose(password);
      else {
        const next = await signIn(String(form.get("email")).trim(), password);
        if (next) {
          setChoose(() => next);
          return;
        }
      }
      openLive();
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <div className="brand">
        <HouseSignal />
        <h1>Khaali Ghar</h1>
        <p>Guards your empty home. No camera, no microphone.</p>
      </div>

      <div className="login-form">
      <form className="card" onSubmit={submit} key={choose ? "new" : "old"}>
        <h2>{choose ? "Choose your own password" : "Family sign-in"}</h2>
        <p className="sub">
          {!config
            ? "Only your family will be able to see your home. Sign-in is coming soon."
            : choose
              ? "At least 10 characters, with small letters and a number."
              : "Only your family can see your home."}
        </p>
        {config && !choose && (
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
        )}
        {config && (
          <label>
            Password
            <input name="password" type="password" autoComplete={choose ? "new-password" : "current-password"} minLength={choose ? 10 : undefined} required />
          </label>
        )}
        {problem && <p className="tone-warn problem" role="alert">{problem}</p>}
        <button className="btn" disabled={!config || busy}>
          <Icon name="lock" /> {!config ? "Sign in (coming soon)" : busy ? "One moment…" : choose ? "Save and open" : "Sign in"}
        </button>
      </form>

      <button className="btn primary big" onClick={openDemo}>
        <Icon name="play" /> Open the demo
      </button>
      <p className="sub center">The demo plays recorded data. It does not show a real home.</p>

      {import.meta.env.DEV && (
        <button className="btn" onClick={devSignIn}>
          Developer only: skip sign-in
        </button>
      )}
      </div>
    </main>
  );
}
