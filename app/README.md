# Khaali Ghar app

The family's phone app for Khaali Ghar. It shows if anything moves in the empty home and asks
"Movement at home. Is it one of you?". It can be added to the phone's home screen.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
cd app
npm install
npm run dev
```

Open the address it prints. To try it on a phone, connect the phone to the same WiFi and open the
"Network" address. To build the real version: `npm run build` (output in `app/dist`).

## Demo and sign-in

- The family signs in with AWS Cognito. Nobody can sign up by themselves. Without a sign-in you see
  the **demo**, which plays data recorded in our test of 17 Dec 2026 and shows "Demo: recorded data"
  on every screen.
- `cloud/deploy.ps1` writes the AWS addresses to `src/data/aws-config.json`. Without that file only
  the demo works.
- `npm run dev` also shows "Developer only: skip sign-in". It opens live mode without data, so it
  shows "Device offline" after 15 seconds. This button is not in the real build.
- `python ../sensing/build_demo.py` rebuilds `src/data/recording.json`, the signals of the demo, from our test recordings.

## How the code is laid out

```
src/data/types.ts      the shared data format (same names as the boards, AWS and Telegram)
src/data/api.ts        the only place screens get data from; picks demo or live
src/data/mock.ts       demo data source
src/data/aws.ts        the real home, through AWS
src/data/auth.ts       family sign-in (Cognito)
src/data/hooks.ts      React hooks on top of api.ts
src/screens/           one file per screen
src/components/        shared pieces (icons, switch, banners)
public/                manifest, service worker and icons (for "Add to Home screen")
```

## Rules we follow

- The walking figure in the Room is a drawing and must always be labelled as one. Never claim it shows where a person is. We only know that something moved, and the distance
  from the distance sensor in a straight line.
- Every status has an icon and words, not only a colour. Buttons are at least 44 pixels tall.
  Works from 360 pixels wide.
- No passwords, keys or tokens in the code. Sample data uses made-up names only.

## AI tools used

- Claude Code (Anthropic) wrote the code with us and helped with planning.
