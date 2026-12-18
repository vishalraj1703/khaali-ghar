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

- Sign-in is a placeholder. AWS Cognito comes later. Until then everyone sees the **demo**, which
  plays data recorded in our test of 17 Dec 2026 and shows "Demo: recorded data" on every screen.
- `npm run dev` also shows "Developer only: skip sign-in". It opens live mode, which has no data
  source yet, so it shows "Device offline" after 15 seconds. This button is not in the real build.
- `npm run recording` rebuilds `src/data/recording.json` from `web/replay.json`.

## How the code is laid out

```
src/data/types.ts      the shared data format (same names as the boards, AWS and Telegram)
src/data/api.ts        the only place screens get data from; picks demo or live
src/data/mock.ts       demo data source
src/data/hooks.ts      React hooks on top of api.ts
src/screens/           one file per screen
src/components/        shared pieces (icons, switch, banners)
public/                manifest, service worker and icons (for "Add to Home screen")
```

To connect AWS: write `src/data/aws.ts` exporting `aws: DataSource` (see `types.ts`), then use it
instead of `notConnected` in `api.ts`. No screen changes.

## Rules we follow

- Never draw a person or where a person is. We only know that something moved, and the distance
  from the distance sensor in a straight line.
- Every status has an icon and words, not only a colour. Buttons are at least 44 pixels tall.
  Works from 360 pixels wide.
- No passwords, keys or tokens in the code. Sample data uses made-up names only.

## AI tools used

- Claude Code (Anthropic) wrote the code with us and helped with planning.
