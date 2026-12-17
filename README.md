# Khaali Ghar

A guard for your empty home, with no camera and no microphone.

In wedding season and winter holidays, whole families travel and the house stays empty. Khaali Ghar uses two small ESP32 boards to notice movement through changes in the WiFi signal between them. The plan is to ask the family "Is it one of you?" before alerting a neighbour.

Built for Winter Hacks 2026 by team hoho_coders.

## Status

| Part | State |
|---|---|
| WiFi movement sensing, one room | First test passed |
| Activity view, replaying a recording | Working |
| Detection running on the board itself | Not started |
| Alerts through AWS and Telegram | Not started |
| Live web app | Not started |

## How the sensing works

Board A sends 100 small WiFi packets a second. Board B reads the channel state information (CSI) of each packet it receives. A still room gives a steady pattern, and a moving body disturbs it.

We check two things:

1. **How much the signal wobbles** over the last second.
2. **How slow the changes are** over the last three seconds. A walking person makes slow, uneven changes. A fan makes fast, regular ones.

## First test, 17 December 2026

One room, one person. Decisions were made twice a second.

| Recording | Decisions | Still | Fan-like | Person-like |
|---|---|---|---|---|
| Empty room, 60 s | 116 | 116 | 0 | 0 |
| Person walking, 40 s | 76 | 0 | 0 | 76 |
| Fan on, room empty, 60 s | 116 | 10 | 105 | 1 |

The limits were chosen using these same recordings, so this does not prove accuracy yet. A second test on new data comes next.

## Limits

- It detects movement, not who it is or where in the room they are.
- Pets may trigger it. It is meant for homes with no people or pets inside.
- It may miss a person who stays still.
- It is a prototype, not a replacement for a certified burglar alarm.

## Try it

Open `web/activity-view.html` in a browser and press Play.

To rebuild that page from the recordings:

```
pip install -r sensing/requirements.txt
python sensing/build_replay.py
```

To record your own, flash `csi_send` and `csi_recv` from [esp-csi](https://github.com/espressif/esp-csi) to two ESP32 boards. Then run this on Windows, with the port of the receiver:

```
python sensing/guided_test.py COM4
```

## Credits

- The test firmware is Espressif's [esp-csi](https://github.com/espressif/esp-csi) examples (Apache 2.0), built with ESP-IDF 5.5.7. It is not copied into this repo.
- Python libraries: NumPy and pySerial.
- AI tools: Claude Code wrote the code and helped with planning. ChatGPT was used for feedback on the idea.
