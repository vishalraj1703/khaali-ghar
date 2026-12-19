# Khaali Ghar

**Nobody home. But the WiFi knew.**

Khaali Ghar ("empty home" in Hindi) guards an empty home with the WiFi that is already there. No camera. No microphone. When somebody comes in, it first asks the family: *"Is it one of you?"*

**[Watch the film (2:57)](https://youtu.be/OTMks5ek_do)** · **[Try the live demo](https://main.d36blatdj0lq6j.amplifyapp.com/?demo#room)**, no login needed · **[Read the writeup](docs/writeup.md)**

![A real test: one of us walks in as the thief, the WiFi signal rises, the family's phone asks, and the siren starts](docs/images/real-test.gif)

*Our real room, the real phone and the real AWS data of the same moment, 19 December 2026, 9:26 PM. One of us plays the thief. The waiting part is played 5 times faster, and the next room is blurred.*

## Why we built it

Diwali, Christmas, any festival season: whole families travel, and homes stay empty for days. If somebody comes in, who notices?

A camera can notice. But many families don't want a lens in their bedroom. A cheap alarm can notice too, but it shouts at the uncle who came to water the plants. **So Khaali Ghar asks before it shouts.**

| The family answers | What happens |
|---|---|
| **YES, it's us** | Nothing. No siren, and no new question for 30 minutes |
| **NO** | The siren starts at home |
| Nobody answers for 2 minutes, and it still moves | The siren starts at home |

## Try it in one minute

1. Open the **[live demo](https://main.d36blatdj0lq6j.amplifyapp.com/?demo#room)** on a phone or a laptop.
2. Press **Simulate a fan**. The signal changes, but nobody is asked.
3. Press **Simulate movement**, and answer **NO**.
4. Stop the alarm, open **History**, then the **Police Report**, and press **Play**. The incident plays again like a video, but without a camera.

The signals in the demo are real recordings from our tests. The family, the times and the AWS answers in it are made up.

![The app: quiet room, the question, the alarm, and the replay in the Police Report](docs/images/app.png)

## One real test, second by second

![The WiFi signal rises from 1 to 44.8 times the empty room when somebody comes in](docs/images/real-alarm.svg)

Somebody opened the door, and **one second after the doorway was crossed the board raised the question**. AWS started sending it to the family's phones about 5 seconds after the crossing. They pressed NO, and the siren started within a second. The second hill is the thief moving again.

On that day the real board asked us 13 times. This is all of them, from the history in AWS:

| The answer | How often | Siren |
|---|---|---|
| **NO**, or no reply for 2 minutes | 6 | Started **6 of 6** times |
| **YES, it's us** | 6 | Stayed quiet **6 of 6** times |
| The board restarted while it was waiting | 1 | Stayed quiet. We don't count this one as a success |

## How can WiFi notice a person?

WiFi in a room is like still water. A person who walks through it makes waves.

![Real WiFi channels while somebody walks slowly](docs/images/wifi-waves.png)

*The lines on the right are 49 real WiFi channels from our room.*

- The **home router** sends WiFi. Our one small **ESP32 board** (Board B) measures how it arrives. This is called channel state information, CSI.
- The board first **learns the empty room** for 20 seconds. After that, everything is compared with it.
- A person makes **slow** waves and a fan makes **fast** ones, so the board can tell them apart.
- An **ultrasonic sensor** at the door tells us that somebody crossed it.
- The board also knows which **family phones** are on the home WiFi. In Auto mode, the guard turns on when all have left.

### What the phones tell us

| What we tried | What happened |
|---|---|
| A family phone goes off the home WiFi | Noticed **2 of 2** times on 19 December, 15 minutes after it was last seen. We wait that long because a sleeping phone is often silent |
| It comes back | Noticed, once |
| Auto mode: the guard turns on when the last phone has left | Passed in our software tests of the board's decisions |
| A stranger's phone, not on our WiFi | A phone **in use** near the board is often heard, a locked one mostly not. So it is only a clue in the history, and never starts the alarm |

We keep no address of a stranger's phone. The signals we measured: [the phone test](docs/phone-nearby-test.md).

The board decides by itself, so the sensing and the siren don't need the internet.

### The hardware

| Board B, the guard | Board A, optional |
|---|---|
| <img src="docs/images/board-b.jpg" alt="Board B: an ESP32 with the ultrasonic sensor and the buzzer on a breadboard" height="420"> | <img src="docs/images/board-a.jpg" alt="Board A: a single ESP32 with only a USB cable" height="420"> |
| An ESP32, the ultrasonic door sensor and the buzzer. It listens, decides and sounds the siren | A second ESP32 with only a USB cable. It sends extra WiFi where the router is far away |

## Where AWS fits

![How an alert travels from the board through AWS to the family](docs/architecture.svg)

| Service | Its job here |
|---|---|
| **IoT Core** | Board B has its own certificate. If the board goes silent, AWS notices |
| **Lambda** | Runs only when something happens |
| **Step Functions** | Asks the family, waits for the answer and decides |
| **DynamoDB** | Live status, history, and every second for the replay |
| **S3 Object Lock** | Keeps a copy of each event that nobody can change, not even us (for 3 days in our test) |
| **Polly** | Speaks the alert in Hindi, for parents and grandparents |
| **API Gateway, Cognito** | Only the signed-in family can see that the home is empty |
| **Amplify** | Hosts the app |
| **Parameter Store, CloudWatch, Budgets** | Secret bot token, logs, and a mail if it gets expensive |

![One real run in AWS Step Functions: ask the family, wait, NO, sound the alarm](docs/images/step-functions-run.svg)

*One real alert in AWS, the one in our film. Step Functions asks the family, waits for the answer, and then sounds the alarm.*

**A record that can't be quietly changed.** Each event carries a fingerprint of itself and of the event before it. We changed one event in the real AWS, and the Police Report noticed. The locked copy still showed the truth.

More: [the AWS part](cloud/README.md) and [how the family uses the Telegram bot](docs/telegram.md).

## What if something fails?

| What fails | What we saw |
|---|---|
| The second board (Board A) is missing | The router and Board B alone raised real alarms. That's why Board A is now optional |
| The door sensor fails | We left its readings out of our door test: WiFi alone still noticed **4 of 4** entries |
| The power is cut | Telegram told the family after **45 seconds** (tested once) |
| The internet is gone | The board is built to decide and sound the siren alone. |

## What it costs

We measured our own use and multiplied it by the AWS list prices in Mumbai, without the free tier. Website hosting, sign-in and tax are not included.

- **All our tests until 19 December, 7:50 PM: about 17 US cents**
- **One home, day and night: about $8 a month.** This is our estimate, with one message every second

## We show what failed, too

| | 18 December | 19 December |
|---|---|---|
| False movements in 30 minutes of empty room | **7** | **2**, after we raised the limit from 2× to 3× |

Both false movements on 19 December came from the optional Board A, on a wall shared with the kitchen.

What it can't do yet:

- It **misses a person who stands completely still**.
- A fan that is slowing down, or a pet, can look like a person.
- It knows that something moved, **not who or where**. The walking figure in the app is only a drawing.
- We tested it in **one real room**, mostly with one person.

It's a student prototype, not a certified burglar alarm. Every test, also the failed ones: **[docs/tests.md](docs/tests.md)**.

## Build your own

You need one ESP32 board, an HC-SR04 distance sensor, a buzzer, ESP-IDF 5.5, Windows and an AWS account.

```powershell
# 1. Save your WiFi name and password outside this repo, and tell the build where they are
powershell -File firmware\set-wifi.ps1
$env:KG_PRIVATE = "E:\esp\private"

# 2. Make everything in AWS, a certificate for the board, and the first family login
powershell -File cloud\deploy.ps1 -Email you@example.com

# 3. Build the board's program and put it on the board
cd firmware\receiver
idf.py -p COM4 build flash
```

Wiring: buzzer on D23, sensor Trig on D18, Echo on D19 through a resistor divider. `firmware/parts-test` checks them. Telegram is optional: `cloud\telegram.ps1`.

Run only the app:

```
cd app
npm install
npm run dev
```

Tests that need no hardware and no AWS account:

```
python -m unittest discover cloud/tests      # 34 tests on a pretend AWS (needs boto3 and moto)
python presence/test_tracker.py              # 8 tests: who is home
python presence/nearby/test_nearby.py        # 3 tests: the phone clue
```

`firmware/tests/guard_test.c` has 25 more checks of the board's decisions.

## What is where

| Folder | What's inside |
|---|---|
| [`firmware/`](firmware) | The boards' programs, in C: sensing, doorway, siren, family phones |
| [`sensing/`](sensing) | The detection rule in Python, our tests and the real recordings |
| [`cloud/`](cloud) | Everything in AWS, made by one template |
| [`app/`](app) | The website and phone app: React, TypeScript, three.js |
| [`presence/`](presence) | Who is home, from the phones on the WiFi |
| [`docs/`](docs) | Writeup, tests and pictures |

## Team hoho_coders

**Vishal Raj** · **Khushi** (team lead) · **Pradhiksha** · **Mounika**

Made between 17 and 20 December 2026 for Winter Hacks 2026, by WeMakeDevs and AWS Builder Center.

## Credits

ESP-IDF and [esp-csi](https://github.com/espressif/esp-csi) by Espressif (our first two tests used its example; it is not copied here), NumPy, pySerial, boto3, moto, paho-mqtt, React, Vite, three.js, and the Anek Latin font by Ek Type. The tools we used are listed in the [writeup](docs/writeup.md#tools-and-other-peoples-work).

## Licence

Our code is under the [MIT licence](LICENSE). The libraries above keep their own licences.
