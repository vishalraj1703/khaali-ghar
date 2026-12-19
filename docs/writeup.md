# Khaali Ghar: a guard for your empty home, with no camera and no microphone

**Try it:** https://main.d36blatdj0lq6j.amplifyapp.com/?demo#room (no login needed; it plays real recordings from our tests)

*DRAFT. Lines marked **[CHECK]** must be confirmed by a real test, or removed, before we submit.*

## The problem

In wedding season and winter holidays, whole families travel and the house stays empty for days. Families come back and can't
even say when somebody came in. A camera could help, but many people don't want one in their bedroom, and it can be covered or stolen.

WiFi motion sensing is not new, and a cheap door sensor can ring a bell. What was missing for our families is what happens **next**: is
it a thief, or an uncle with a key? Khaali Ghar asks the family first, then gets help, and keeps a record the police can use.

## What we built

Khaali Ghar ("empty house") notices movement from the WiFi that is already in the room.

- **One small ESP32 board and the home's own router.** The router sends WiFi, and our board (Board B) measures how the signal arrives. A moving body
  disturbs it, like a hand in water. The decision is made on Board B, so it also works without internet. We started with two boards. In our door test the router alone saw all 4 entries and the second
  board saw none, so the family needs only one. Board A stays as an option for homes where the router is far away; its best place is still to be tested.
  Board B works with whichever signals it hears: the router, Board A or both. It learns the empty room for each one, and a signal that drops out does not stop the other.
- **A doorway sensor** (ultrasonic) tells us that someone crossed the door.
- **Family phones.** Board B knows which family phones are on the home WiFi. When all have left, the guard turns on by itself.
  Someone comes in and no family phone is there? Then it asks.
- **It asks before it shouts.** "Someone came in and no family phone is here. Is it one of you?" The family answers YES or NO in
  the app or on Telegram. After NO, or when nobody answers and it keeps moving, the buzzer sounds and a trusted neighbour is asked to check
  **from outside**.
- **Police Report.** Exact times of every step, ready to share. We can't tell the police who it was. We can tell them exactly when,
  so they know which minutes of camera footage to look at.
- **Replay, like a video but without a camera.** The report plays the incident again, second by second: the room, the door
  sensor and the WiFi signals. AWS IoT Core saves the board's readings straight into DynamoDB while the guard is on or
  something moves. They are deleted after 30 days. Our first real one has 153 seconds, with none missing.

## Where AWS fits

![Architecture](architecture.svg)

| Service | Why we need it |
|---|---|
| **IoT Core** | Board B has its own certificate and may only use its own topics. If it disappears, IoT Core sends its "last will", so cutting the power is noticed too |
| **Step Functions** | Waits 1 or 2 minutes for an answer, also when every phone is off, and then decides. Each alert can be followed step by step in the console |
| **Lambda** | Small programs that run only when something happens |
| **DynamoDB** | Live status and history. Each event carries a fingerprint (SHA-256) made from itself and the fingerprint of the event before it |
| **S3 Object Lock** | A copy of every event that nobody can change or delete before its time is over, not even the account owner. 3 days in our test; a real home would use about 90 |
| **API Gateway + Cognito** | Only the signed-in family can see that the house is empty. Nobody can sign up by themselves |
| **Amplify** | Hosts the app, which can be added to the phone's home screen |
| **Polly** | Speaks the alert in Hindi, for parents and grandparents who don't read English |
| **SSM Parameter Store, CloudWatch, Budgets** | Encrypted bot token, logs, and a mail if the cost passes our limit |

We used the main idea of a blockchain (linked fingerprints) without running one: one family doesn't need a network of strangers to agree.
We changed an event in the real AWS, and the report noticed. On a test copy of AWS we also rebuilt every fingerprint to hide the change. The locked copy still gave it away.

### Made for more than one home

**Flexible.** Nothing about our test room is built into the sensing: Board B learns how *each* room feels when it is empty. In
"Set up your room" a family arranges their own room (size, door, furniture, boards), gets tips for placing the boards, and presses
"Learn my empty room". The 3D picture follows their layout. The picture is only a drawing; the sensing doesn't use it.

**Scalable.** There is no server of ours that could get too small. IoT Core, Lambda, Step Functions and DynamoDB (on-demand) grow with
the number of messages, and we pay for what is used. The template already takes
the home's id (`DeviceId`) as a setting. *So far it is made for one home.* For many homes in one system, we still have to connect each login to its own home, so that families never see each other's data.
Every record already carries its home's id, and each board may only use its own topics.

**Available.** Lambda, DynamoDB and S3 store and run in several data centres (Availability Zones) of a region, without extra work from us.
At home, the decision and the buzzer are on Board B, so they work without internet. Events from an outage are sent later. If the board itself
goes silent, AWS tells the family.

**It runs in AWS now.** On 19 December a laptop played Board B, with the board's own certificate and recorded signals. The question was ready for the app in
1 to 2 seconds, NO and YES reached the board's topic, and the Police Report matched every locked copy.

**The whole chain with the real Board B, 19 December, 1:51 PM, the first of four.** Guard on from the app, room empty, then one of us came in through the door. Board A was not connected: the home router's WiFi and the doorway sensor were enough.

| Time | What happened |
|---|---|
| 1:51:41 | Board B: "Someone came in through the door. Is it one of you?" The doorway sensor and the WiFi agreed |
| 1:51:46 | AWS started the question, 5 seconds later |
| 1:53:05 | NO on the app, and the alarm started on the board in the same second |
| 1:53:12 | YES on the app, and the alarm stopped |

The Police Report has these events, and each one matches its locked copy.

## Our tests, also the failed ones

| Test | Result |
|---|---|
| Fixed limit, new recordings (17 Dec) | **Failed**: missed slow walking and a door opening. We changed the rule so that the board learns the empty room first |
| New rule, locked before the test (17 Dec) | Saw slow walking, walking with the fan on, and the door. Quiet with only the fan running. **Missed** a person standing still. **False alert** from a fan slowing down |
| Measuring the distance to a person (18 Dec) | **Failed**: clothes swallow the sound. We now use that sensor only for "the doorway was crossed" |
| Coming in through the door, 4 times (18 Dec) | Doorway sensor 4 of 4, router WiFi 4 of 4 (14 to 20 times the empty room), **Board A's WiFi 0 of 4**. Where the router is weak, we depend on the doorway sensor |
| 30 minutes of empty room (18 Dec) | **Failed**: 7 short false movements. We raised the limit from 2x to 3x the empty room. In the same log, 3x was only reached for single seconds, and the rule needs 3 in a row |
| Fan or person, on our 17 Dec recordings | Walking looked like a person 100% of the time, only the fan looked like a fan 96%. The limit was chosen from the same recordings |
| Fan slowing down, with the new limit | **Still a false alert** |
| The whole chain on the real board and AWS (19 Dec) | 4 real alarms, all worked: three with NO, one where nobody answered for 2 minutes. In the third the doorway sensor noticed at 5:04:08 PM and the family was asked 2 seconds later. One of the four was answered by a parent |
| A phone in a pocket (19 Dec) | The phone was almost silent. The WiFi saw the walking person in all 20 readings we logged, at 4 to 18 times the empty room. [Details](phone-nearby-test.md) |
| Doorway sensor after it was moved (19 Dec) | **Failed**: two surfaces answered in turn and it said "crossed" nearly all the time. It now learns the whole normal range, and still sees 4 of 4 recorded entries. **Failed again** when somebody stood near the door while it learned: it then said "crossed" for half an hour. Now it corrects itself in about a minute |
| 30 minutes of empty room again, 3x limit, read through AWS (19 Dec) | **2 short false movements**, down from 7. Both came from the optional Board A, which hung on a wall shared with the kitchen: WiFi passes through walls. The router's signal was above 3x for 3 single seconds only, so alone it would not have reported movement. The doorway sensor had 0 false crossings |
| Telegram (19 Dec) | The question and the Hindi voice message reached a real phone. The neighbour message is not tested yet |
| Power cut (19 Dec) | We took the power away from Board B. 45 seconds after its last reading, Telegram said that the home device is offline. One test |
| **[CHECK]** Walking test: 2 normal and 2 slow entries, night guard, away guard | ___ |

One real room and one person. Other rooms can be set up, but we have not tested the sensing there. This is a prototype, not a certified burglar alarm.

## What it can't do

- It knows that something moved, not who or where. The walking figure in the app is only a drawing, and the app says so.
- It can miss someone who stands completely still.
- A pet, or a fan that is slowing down after it was switched off, can look like a person. Switch fans off before you leave.
- It sees phones only if they join the home WiFi.
- The router and the board need power. A power cut is reported, but nothing is watched during it.

## What we learned

**[Each of us: one honest sentence.]**

## What's next

Many homes in one system, more rooms per home, a battery, and recognising the family by how they walk. Researchers have shown this with WiFi; we have not tried it.

## Team hoho_coders

- **Vishal:** boards, wiring, testing, AWS and putting it together
- **Pradhiksha:** phone detection
- **Khushi:** the app: sign-in page, demo and Home screen
- **Mounika:** Telegram bot **[CHECK]**

## AI tools and other people's work

- **Claude Code** (Anthropic) wrote most of the code with us and helped with planning, tests and this text. **ChatGPT** gave feedback on the idea.
- ESP-IDF and esp-csi (Espressif), NumPy, pySerial, React, Vite, three.js, Anek Latin font (Ek Type). Details are in the README.
