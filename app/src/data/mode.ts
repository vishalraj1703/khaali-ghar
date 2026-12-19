// Who is using the app, and which data they see.
//
// Live data needs a family sign-in (auth.ts); everyone else sees the demo.
// In local development only (npm run dev) there is a "skip sign-in" button, to test
// the live screens without data. It is removed from the real build.

import { forgetLogin, hasLogin } from "./auth";

const SIGNED_IN = "kg-dev-signed-in";
const MODE = "kg-mode"; // "demo" | "live" | missing = show the sign-in screen

export const isSignedIn = () => hasLogin() || (import.meta.env.DEV && localStorage.getItem(SIGNED_IN) === "1");

// A link that ends with ?demo opens the demo at once, without the sign-in screen.
if (new URLSearchParams(location.search).has("demo")) {
  localStorage.setItem(MODE, "demo");
  history.replaceState(null, "", location.pathname + location.hash);
}

// Show the app (not the sign-in screen) once someone signed in or chose the demo.
export const hasChosen = () => isSignedIn() || localStorage.getItem(MODE) === "demo";

// Demo is always on without a sign-in.
export const isDemo = () => !isSignedIn() || localStorage.getItem(MODE) !== "live";

// Changing mode reloads the page, so api.ts picks the right data source from the start.
const reload = () => location.reload();

// Signing in, signing out or changing the mode in another tab: this tab follows, so it never shows demo data as real.
addEventListener("storage", (e) => {
  if (e.key === MODE || e.key === null) reload();
});

export function openDemo() {
  localStorage.setItem(MODE, "demo");
  reload();
}

export function openLive() {
  localStorage.setItem(MODE, "live");
  reload();
}

export function devSignIn() {
  localStorage.setItem(SIGNED_IN, "1");
  openLive();
}

export function signOut() {
  forgetLogin();
  localStorage.removeItem(SIGNED_IN);
  localStorage.removeItem(MODE);
  reload();
}

export function setDemo(on: boolean) {
  if (!on && !isSignedIn()) localStorage.removeItem(MODE); // live data needs a sign-in
  else localStorage.setItem(MODE, on ? "demo" : "live");
  reload();
}
