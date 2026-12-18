I'm building the "who is home" part of our Winter Hacks 2026 project, "Khaali Ghar". Please help me step by step. Explain briefly what you do, and keep the code simple enough for teammates to review.

## The project

Khaali Ghar guards an empty home with no camera and no microphone. Two ESP32 boards sense movement through changes in the WiFi signal. When the family's phones are all away for 15 minutes, the guard turns ON by itself. If there's movement while it's ON, the family is asked "Movement at home. Is it one of you?".

**My job:** tell the system whether family phones are at home. It is used to:

1. Turn the guard ON when every family phone has been away for 15 minutes.
2. Pause the alarm and ask "Is everything OK?" when a family phone comes back during an alert.
3. (Bonus) Notice an **unknown device** joining the home WiFi while the family is away.

Repo: https://github.com/vishalraj1703/khaali-ghar. The hardware is two basic ESP32 DevKit boards (ESP-IDF 5.5). Board B is already on the home WiFi, so the simplest place for this is a small module that runs on Board B. A laptop Python prototype first is fine.

## What the output must look like (important)

The boards, AWS, the app and Telegram all use these exact names.

```ts
interface Person { name: string; home: boolean; lastSeen: string | null; }  // lastSeen: ISO time
// plus one summary
{ "anyFamilyHome": true, "people": [Person, ...], "unknownDevices": 0 }
```

On Board B, put it in two files, `firmware/receiver/main/presence.c` and `presence.h`, with a function like `presence_get(...)` that fills this summary. Don't change other files; we will connect it.

## Things to know before choosing a method

- Phones change their WiFi MAC address for privacy, and use a different "random" one per network. On the **home** network it is usually fixed, so read each family phone's MAC for the home WiFi from the phone's WiFi details, or ask the family to turn off "random MAC" for that network.
- A locked phone sleeps. It often doesn't answer pings for many seconds or minutes, but usually stays connected to the WiFi. So "didn't answer for 30 seconds" does **not** mean the phone left. Use a long timeout (we use 15 minutes for leaving), and look for any sign of life: an answer to ARP or ping, or any frame from that MAC.
- Phone probe requests in the air use random MACs, so detecting an unknown phone **nearby** that isn't on our WiFi is not reliable. Don't claim it. An unknown device **joining our WiFi** is something we can detect honestly.

## Tests you must run and write down

1. Phone on the home WiFi, screen **locked for 20 minutes**, lying still: it must stay "home" the whole time.
2. Walk away with the phone, out of WiFi range: "away" after the timeout, with `lastSeen` correct.
3. Come back: "home" again, and how many seconds it took.
4. Two phones, one leaves: `anyFamilyHome` stays true.

Write the results honestly in `presence/README.md`, including what failed.

## Rules

- Phone MAC addresses are personal data. Keep the real list in a file **outside the repo** (like our WiFi password in `E:\esp\private\`), never on GitHub, and never in screenshots.
- No WiFi passwords, tokens or keys in the code.
- List the AI tools you used in `presence/README.md`.

## How to work

Work on a git branch called `presence`. Make small commits. We will review and merge it. First goal: a laptop or board test that prints `home` / `away` for one phone with its lock screen on.
