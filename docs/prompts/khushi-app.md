I'm building the phone app for our Winter Hacks 2026 project, "Khaali Ghar". Please build it with me step by step. Explain briefly what you do, and keep the code simple enough for teammates to review.

## The project

Khaali Ghar guards an empty home with no camera and no microphone. When a family travels, two ESP32 boards sense movement through changes in the WiFi signal. The system then asks the family on their phones: "Movement at home. Is it one of you?"

- They press YES: no alarm.
- They press NO, or don't reply within 2 minutes while movement continues: a buzzer sounds at home and a trusted neighbour gets a message.

The cloud part runs on AWS, and a teammate is doing Telegram alerts. My job is the app. It must work with sample data now, and connect to AWS later without changing the screens.

Repo: https://github.com/vishalraj1703/khaali-ghar. Look at `web/activity-view.html` there. It is a working replay page with our room plan and signal graph, and its style is the one to follow.

## What to build

A mobile-first web app that can be installed to the phone's home screen (a PWA, with a manifest and a service worker). Use React with Vite and TypeScript. Put everything in an `app/` folder at the top of the repo.

Screens:

1. **Home:** a big status card ("All quiet", "Checking movement", "Movement at home"), device online or offline, guard ON/OFF switch, and a "Simulate movement" button for the demo.
2. **Live room:** a simple top-down room plan with Board A, Board B and the router, and the WiFi lines between them. A line glows when its signal is disturbed. Show the ultrasonic distance when there is one. Add a small graph of the last 60 seconds of movement level. Keep the room drawing in its own component, `LiveRoom`, because we will replace it later with a 3D room.
3. **Alert:** full-screen "Movement at home. Is it one of you?", with big YES and NO buttons and a 2-minute countdown. Also an "Expecting someone" button that pauses alerts for a chosen time.
4. **History:** a list of past events with time and type, newest first.
5. **Family:** which family phones are at home, and the neighbour's name.
6. **How it works:** a diagram of the AWS flow that lights up step by step during an alert: Board B → AWS IoT Core → Lambda → Step Functions (waits 2 minutes for YES/NO) → Telegram and this app, with DynamoDB saving events. Each box has a one-line plain-English explanation, for example "Step Functions: waits for your answer, even if your phone is off". Drive it from the events: `alert_sent` lights the first boxes, `answered_yes`/`answered_no`/`no_answer` the waiting box, `alarm` and `neighbour_told` the last ones.

**Demo mode:** a switch, on by default when there is no login, that plays sample data and shows a clear "Demo: recorded data" label on every screen. Judges may open the app when our boards are switched off, so the app must never look broken. When live and no update has arrived for 15 seconds, show "Device offline" instead.

## Rules

- **Never draw a person or a person's position.** We only know that something moved, and how far it was from the distance sensor in a straight line. The room or line glows; no human figure, no dot except at the measured distance. (Changed on 18 December: the 3D room shows a walking figure, always labelled as a drawing.)
- Every status uses an icon and text, not colour alone. Text must be readable in sunlight.
- Dark theme like `web/activity-view.html`: page #0b0b0b, cards #191919, text #efefef, quiet #0aac23, warning #fbb315, movement #dc3c3d.
- Simple English on every screen. No technical words like CSI, MQTT or subcarrier.
- Buttons at least 44 pixels tall. It must work on a 360 pixel wide phone.
- No passwords, keys or tokens in the code. Use made-up sample data only, never real names, phone numbers or addresses.
- Add a login screen that is a placeholder for now. We will connect AWS Cognito later. The app shows when a home is empty, so it must not be open to anyone.

## The data layer (important)

All screens must get data only through `app/src/data/api.ts`, never directly. For now it uses a mock in `app/src/data/mock.ts`. Later we write `aws.ts` with the same functions, and swap it in one place. Use exactly these names, because the boards, AWS and Telegram use the same format.

```ts
export type State = "quiet" | "checking" | "movement";

// Sent by the home device about once a second.
export interface Live {
  deviceId: string;           // "home-1"
  ts: string;                 // ISO time, e.g. "2026-12-18T21:42:05+05:30"
  online: boolean;
  armed: boolean;             // guard ON or OFF
  state: State;
  level: number;              // movement compared with the empty room: 1 = like empty, 2+ = movement
  links: {                    // the WiFi lines; a line is missing if that sender is off
    A?: { ok: boolean; level: number };   // Board A to Board B
    R?: { ok: boolean; level: number };   // home router to Board B
  };
  distanceCm: number | null;  // ultrasonic distance, null if nothing in front of it
}

export type EventKind =
  | "movement" | "alert_sent" | "answered_yes" | "answered_no" | "no_answer"
  | "alarm" | "neighbour_told" | "armed" | "disarmed"
  | "family_left" | "family_home" | "offline" | "online" | "simulated";

export interface HomeEvent { id: string; ts: string; kind: EventKind; text: string; }

export interface Alert {
  id: string;
  startedAt: string;
  deadline: string;           // startedAt + 2 minutes
  status: "waiting" | "family" | "alarm" | "cancelled";
}

export interface Person { name: string; home: boolean; lastSeen: string | null; }

// Functions in api.ts
subscribeLive(onLive: (l: Live) => void): () => void;   // returns unsubscribe
getEvents(): Promise<HomeEvent[]>;
getActiveAlert(): Promise<Alert | null>;
subscribeAlerts(onAlert: (a: Alert | null) => void): () => void;
answerAlert(id: string, answer: "yes" | "no"): Promise<void>;
setArmed(on: boolean): Promise<void>;
expectSomeone(minutes: number): Promise<void>;
simulateMovement(): Promise<void>;
getFamily(): Promise<{ people: Person[]; neighbour: string }>;
```

The mock should feel real: mostly "quiet" with level near 1; "Simulate movement" goes to "checking" for 3 seconds, then "movement" with level 3 to 8, then opens the alert with a countdown. YES or NO changes the alert status and adds events to History. If the countdown ends, status becomes "alarm".

## How to work

1. Start with the data layer and the mock, then Home, then Alert, then Live room, then History and Family.
2. Commit small steps with clear messages, on a branch called `app`. Don't push to `main`. Vishal will review it and merge.
3. Add `app/README.md` saying how to run it (`npm install`, `npm run dev`) and which AI tools were used. The hackathon requires listing them.
4. Test on a phone-sized screen in the browser after each screen.

Deadline: Home, Alert and Live room by Friday night; the rest by Saturday afternoon.

Start by creating the project and the data layer, then show me the Home screen.
