# Khaali Ghar

A guard for your empty home, with no camera and no microphone.

In wedding season and winter holidays, whole families travel and the house stays empty. Khaali Ghar uses two small ESP32 boards to notice movement through changes in the WiFi signal between them. It asks the family "Is it one of you?" before alerting a neighbour.

![How an alert travels](docs/architecture.svg)

Built for Winter Hacks 2026 by team hoho_coders.

## Status

| Part | State |
|---|---|
| WiFi movement sensing, one room | Three tests done, results below |
| Both boards on home WiFi | Working |
| Buzzer and distance sensor on Board B | Wired and tested |
| Activity view, replaying the first recording | Working |
| Detection running on the board itself | Working. 18 Dec: 4 of 4 entries seen, none false in one minute of empty room. The 30-minute empty test the same evening gave 7 short false movements, so the limit went from 2x to 3x the empty room; a new empty test is still to do |
| Doorway sensor (the distance sensor, looking across the door) | Working. 4 of 4 entries seen in the same test |
| Away, Home and Night modes, and the local alarm | Working on the board with test commands; 25 logic cases pass on a PC; Night not tried at night yet |
| Who is home, from the phones on the WiFi | Runs on the board; tested with a laptop, real phones still to do |
| Phone app | All screens work: sign-in, Home, live 3D room, YES / NO question, History, Family, How. Tested on a laptop; not tried on a phone yet |
| Police Report, with a record that shows if it was changed | Works with the pretend AWS: changed, removed and re-linked events are all noticed. Not running in AWS yet |
| Set up your room: any room size, door and furniture, with the 3D picture following | Works in the app's demo. Saving and "Learn my empty room" are tested with the pretend AWS, not on the real board. Sensing is tested in one real room only |
| Unknown devices joining the home WiFi | Written for the board, not tested yet. Only information, never an alarm |
| Alerts through AWS and Telegram | Written ([cloud](cloud/README.md)) and tested on a laptop with a pretend AWS (30 tests), and Board B over an encrypted connection to a stand-in. Not running in AWS yet |

## How the sensing works

Board B listens to two WiFi signals and reads the channel state information (CSI) of each packet:

- **Board A**, which broadcasts 100 small packets a second.
- **The home router**, which Board B pings 50 times a second.

A still room gives a steady pattern, and a moving body disturbs it. The current rule (`sensing/detect2.py`) works like this:

1. Learn the room while it is empty, for 20 seconds.
2. Over the last 5 seconds, compare slow changes (0.3 to 3 Hz, like a person) and fast changes (8 to 20 Hz, like a fan) with the empty room.
3. Alert if slow changes are at least 3 times the empty room (2 times until 18 December, and still 2 times for 10 seconds after someone crosses the doorway), and stand out from the fast ones, for 3 seconds in a row.

The two signals are scored separately for now. Combining them is the next step.

## Tests, 17 December 2026

One room, one person, all on the same evening.

**Test 1** used a fixed limit. It separated an empty room, normal walking and a fan, but we chose the limit from that same data.

**Test 2** used new recordings with the limit locked, and the rule failed. It missed slow walking, walking with the fan on, and a door opening. Slow walking disturbs the signal about 3 times less than normal walking. So we changed the rule to learn the empty room first.

**Test 3** used new recordings with the new rule locked before the test:

| What happened | Board A signal | Router signal |
|---|---|---|
| Empty room, 60 s | Quiet | Quiet |
| Door opening and closing | Alert | Alert |
| Walking slowly | Alert | Alert |
| Walking with the fan on | Alert | Alert |
| Fan only, room empty | Quiet | Quiet |
| Standing still | **Missed** | **Missed** |
| Empty room, fan just switched off | **False alert** | **False alert** |

The false alert came from the fan slowing down. Its rhythm in the router signal fell smoothly from 0.9 to 0.3 beats a second and then stopped.

The router signal reacted more strongly to walking. But when we later moved Board B to another room, with weaker WiFi, the router signal disappeared. We treat Board A as the main sensor and the router as an extra.

Still to do: a long recording of an empty room, to measure how often false alerts happen.

## Limits

- It detects movement, not who it is or where in the room they are.
- It does not detect a person who stands still.
- A fan that is slowing down can look like a person. Switch fans off before leaving.
- Pets may trigger it. It is meant for homes with no people or pets inside.
- The router signal depends on the router and on the distance to it.
- It has only been tested in one room with one person.
- It is a prototype, not a replacement for a certified burglar alarm.

## Try it

Open `web/activity-view.html` in a browser and press Play. It replays the first test.

To rebuild that page from the recordings:

```
pip install -r sensing/requirements.txt
python sensing/build_replay.py
```

To run it on two ESP32 boards, you need ESP-IDF 5.5 and Windows:

1. Run `firmware/set-wifi.ps1`. It saves your WiFi name and password outside this repo, in `E:\esp\private`. Change the path in the script if you need to.
2. Set the environment variable `KG_PRIVATE` to that folder.
3. Build and flash `firmware/sender` to Board A and `firmware/receiver` to Board B with `idf.py`.
4. Run `python sensing/third_test.py COM4`, with the port of Board B. A voice guides you through the test.

`firmware/parts-test` checks the buzzer (D23) and the HC-SR04 distance sensor (Trig D18, Echo D19 through a resistor divider).

## Credits

- Tests 1 and 2 used Espressif's [esp-csi](https://github.com/espressif/esp-csi) example firmware (Apache 2.0), which is not copied into this repo. Our own firmware is in `firmware/` and is built with ESP-IDF 5.5.7.
- Python libraries: NumPy and pySerial; boto3 and moto for the AWS part and its tests.
- App: React, Vite, TypeScript and three.js.
- Font: Anek Latin by Ek Type (SIL Open Font License), from Fontsource.
- AI tools: Claude Code wrote the code and helped with planning. ChatGPT was used for feedback on the idea.
