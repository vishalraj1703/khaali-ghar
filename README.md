# Khaali Ghar

A guard for your empty home, with no camera and no microphone.

In wedding season and winter holidays, whole families travel and the house stays empty. Khaali Ghar uses one small ESP32 board and the home's own WiFi router to notice movement through changes in the WiFi signal. It asks the family "Is it one of you?" before alerting a neighbour.

![How an alert travels](docs/architecture.svg)

Built for Winter Hacks 2026 by team hoho_coders.

## See it in one minute

1. Open **https://main.d36blatdj0lq6j.amplifyapp.com/?demo#room**. No login needed for the demo.
2. Press **Simulate a fan**. The signal changes, but nobody is asked.
3. Press **Simulate movement**. Somebody comes in, and the app asks the family. Answer **NO**.
4. Open **History**, then the Police Report, and press **Play**: the room and the signals play the incident again. Open **How** for our real test and the way of an alert through AWS.

The signals in the demo are real recordings from our tests, unchanged. The family, the times and the AWS answers in the demo are made up.

## What is real, and what is not yet (19 December)

| Part | State |
|---|---|
| WiFi sensing on the board | **Real.** One room, one person. 4 of 4 entries seen on 18 Dec |
| Doorway sensor, buzzer, Away / Home / Night modes | **Real**, on the board. 25 logic cases pass on a PC. Night not tried at night yet |
| AWS: question, YES / NO, alarm, history, Police Report | **The real board is connected to AWS since 19 Dec**, and its live movement shows on the website. The whole chain (door, question, NO, alarm, YES, report) worked in 4 of 4 real alarms. Board A was not connected in the first: the router's WiFi and the doorway sensor did it |
| Replay of an incident | **Real**: the first real one has 153 seconds, with none missing. Readings are kept for 30 days |
| Power cut | **Tested once**: Telegram said so 45 seconds after the last reading |
| A changed event is noticed | **Tested in the real AWS**: we changed one event, the report said so, and we put it back. Removing events and rebuilding every fingerprint were tested on a pretend AWS |
| App | **Online.** All screens tested on a laptop in phone, tablet and laptop sizes. Not on real phones yet |
| Telling a fan from a person | **Works on our recordings** (below), and now loaded on the board. No live fan test yet |
| Who is home, from the phones on the WiFi | **Real**: Board B sees a family phone by itself and the website shows it as home. It also wrote down by itself when the phone left (after 15 minutes) and came back. An alarm closing because a family phone comes home is not tested yet |
| A phone in use close to the board | **A clue only**, never an alarm. Noticed while scrolling or using the torch, mostly not when locked: [the test](docs/phone-nearby-test.md) |
| Telegram, with Hindi voice messages (Amazon Polly) | **Works on a real phone since 19 Dec**: commands, the question and the voice message. The message to the neighbour is not tested yet |
| Set up your room | Works in the demo. The sensing is tested in one real room only |
| Empty room for 30 minutes | **Failed on 18 Dec** with the 2x limit: 7 short false movements. The limit is now 3x. **On 19 Dec: 2 short false movements**, both from the optional Board A on a wall shared with the kitchen. The router's signal alone stayed below the rule, and the doorway sensor had none |

## How the sensing works

We started with two boards. Our door test showed that the home router alone saw all 4 entries, so Board A is now optional. Board B uses whichever signals it hears, and learns the empty room for each one.

Board B can listen to two WiFi signals and reads the channel state information (CSI) of each packet:

- **Board A** (optional, for homes where the router's signal is weak), which broadcasts 100 small packets a second.
- **The home router**, which Board B pings 50 times a second.

A still room gives a steady pattern, and a moving body disturbs it. The current rule (`sensing/detect2.py`) works like this:

1. Learn the room while it is empty, for 20 seconds.
2. Over the last 5 seconds, compare slow changes (0.3 to 3 Hz, like a person) and fast changes (8 to 20 Hz, like a fan) with the empty room.
3. Alert if slow changes are at least 3 times the empty room (2 times until 18 December, and still 2 times for 10 seconds after someone crosses the doorway), and stand out from the fast ones, for 3 seconds in a row.

Each signal is scored separately. Movement in either one counts.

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

The router signal reacted more strongly to walking. But when we later moved Board B to another room, with weaker WiFi, the router signal disappeared. So neither signal is enough alone.

## Door test, 18 December 2026

One person came in, walked around and went out, four times. Board B decided by itself.

| | Empty room | Entry 1 | Entry 2 | Entry 3 | Entry 4 |
|---|---|---|---|---|---|
| Router signal, highest | 1.4x | 19.9x | 14.5x | 19.7x | 18.1x |
| Board A signal, highest | 1.4x | 1.4x | 1.3x | 1.3x | 1.4x |
| Doorway sensor | clear | crossed | crossed | crossed | crossed |

Board A's signal saw none of these entries, so here the detection came from the router and the doorway sensor. Where the router is weak, entries rest on the doorway sensor. The board's limit was 2x that day.

## Fan or person?

Measured on the test 3 recordings with today's 3x limit. We chose the fan limit from the same recordings, so a fresh test is still needed.

| Recording | Looks like a person | Looks like a fan |
|---|---|---|
| Walking slowly | 100% | 0% |
| Walking with the fan on | 100% | 0% |
| Only the fan | 4% | 96% |
| Empty room | 0% | 0% |

"Looks like a person" means slow changes. A moving door or a pet makes them too. The fan slowing down after it was switched off **still gives a false alert** with the 3x limit.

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

To run it, you need one ESP32 board (a second one as Board A is optional), ESP-IDF 5.5 and Windows:

1. Run `firmware/set-wifi.ps1`. It saves your WiFi name and password outside this repo, in `E:\esp\private`. Change the path in the script if you need to.
2. Set the environment variable `KG_PRIVATE` to that folder.
3. Build and flash `firmware/sender` to Board A and `firmware/receiver` to Board B with `idf.py`.
4. Run `python sensing/third_test.py COM4`, with the port of Board B. A voice guides you through the test.

`firmware/parts-test` checks the buzzer (D23) and the HC-SR04 distance sensor (Trig D18, Echo D19 through a resistor divider).

## Credits

- Tests 1 and 2 used Espressif's [esp-csi](https://github.com/espressif/esp-csi) example firmware (Apache 2.0), which is not copied into this repo. Our own firmware is in `firmware/` and is built with ESP-IDF 5.5.7.
- Python libraries: NumPy and pySerial; boto3, moto and paho-mqtt for the AWS part and its tests.
- App: React, Vite, TypeScript and three.js.
- Font: Anek Latin by Ek Type (SIL Open Font License), from Fontsource.
- AI tools: Claude Code wrote the code and helped with planning. ChatGPT was used for feedback on the idea.
