// Family sign-in with AWS Cognito, using its web address directly (no extra library).

import { config } from "./config";

const KEY = "kg-refresh"; // the long-lived token; the password is never saved
let token = "";
let tokenUntil = 0;
let refreshing: Promise<string> | null = null;

interface Tokens {
  IdToken: string;
  RefreshToken?: string;
  ExpiresIn: number;
}
interface CognitoReply {
  AuthenticationResult?: Tokens;
  ChallengeName?: string;
  Session?: string;
}

export class LoginError extends Error {}

async function cognito(action: string, body: object): Promise<CognitoReply> {
  if (!config) throw new LoginError("AWS is not set up yet.");
  let res: Response;
  try {
    res = await fetch(config.login ?? `https://cognito-idp.${config.region}.amazonaws.com/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-amz-json-1.1", "X-Amz-Target": `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify({ ClientId: config.clientId, ...body }),
    });
  } catch {
    throw new Error("No internet. Please try again.");
  }
  const data = await res.json();
  if (res.ok) return data;
  const type = String(data.__type ?? "");
  if (type.includes("NotAuthorized")) throw new LoginError("Wrong email or password.");
  if (type.includes("InvalidPassword")) throw new LoginError("Use at least 10 characters, with small letters and a number.");
  if (type.includes("TooManyRequests") || type.includes("LimitExceeded")) throw new Error("Too many tries. Wait a minute.");
  throw new Error("Sign-in did not work. Please try again.");
}

function keep(t: Tokens) {
  token = t.IdToken;
  tokenUntil = Date.now() + (t.ExpiresIn - 60) * 1000;
  if (t.RefreshToken) localStorage.setItem(KEY, t.RefreshToken);
}

export const hasLogin = () => !!config && !!localStorage.getItem(KEY);

export function forgetLogin() {
  token = "";
  localStorage.removeItem(KEY);
}

// The first sign-in uses a temporary password from the mail; then `choosePassword` is returned.
export async function signIn(email: string, password: string) {
  const r = await cognito("InitiateAuth", {
    AuthFlow: "USER_PASSWORD_AUTH",
    AuthParameters: { USERNAME: email, PASSWORD: password },
  });
  if (r.AuthenticationResult) {
    keep(r.AuthenticationResult);
    return null;
  }
  if (r.ChallengeName !== "NEW_PASSWORD_REQUIRED") throw new LoginError("This sign-in needs a step the app does not know.");
  return async function choosePassword(newPassword: string) {
    const done = await cognito("RespondToAuthChallenge", {
      ChallengeName: "NEW_PASSWORD_REQUIRED",
      Session: r.Session,
      ChallengeResponses: { USERNAME: email, NEW_PASSWORD: newPassword },
    });
    keep(done.AuthenticationResult!);
  };
}

// A token for our API. Gets a new one when the old one is about to end.
export async function getToken(): Promise<string> {
  if (token && Date.now() < tokenUntil) return token;
  refreshing ??= cognito("InitiateAuth", {
    AuthFlow: "REFRESH_TOKEN_AUTH",
    AuthParameters: { REFRESH_TOKEN: localStorage.getItem(KEY) },
  })
    .then((r) => {
      keep(r.AuthenticationResult!);
      return token;
    })
    .catch((e) => {
      if (e instanceof LoginError) {
        forgetLogin(); // the sign-in has ended: show the sign-in screen
        location.reload();
      }
      throw e;
    })
    .finally(() => (refreshing = null));
  return refreshing;
}
