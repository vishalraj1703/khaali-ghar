# Khaali Ghar: a guard for your empty home, with no camera and no microphone

- **Film (2:57):** https://youtu.be/OTMks5ek_do
- **Live demo, no login needed:** https://main.d36blatdj0lq6j.amplifyapp.com/?demo#room
- **Code:** https://github.com/vishalraj1703/khaali-ghar

[![Nobody home. WiFi knew.](images/film.jpg)](https://youtu.be/OTMks5ek_do)

## The problem

Diwali, Christmas, any festival season: whole families travel, and the house stays empty for days. If somebody comes in, the family often finds out
only when they are back, and can't even say when it happened.

A camera could help, but many people don't want one in their bedroom, and it can be covered or stolen. WiFi motion sensing is not new,
and a cheap door sensor can ring a bell. What was missing for our families is what happens **next**: is it a thief, or an uncle with a key?

**Who it's for:** families who leave home for a wedding, a festival or a holiday, and parents and grandparents who would rather hear an alert in Hindi than read an app.

## What we built

Khaali Ghar ("empty home" in Hindi) notices movement from the WiFi that is already in the room, and **asks before it shouts**.

- **Two small ESP32 boards and the home's own router.** The home router sends WiFi, and Board B, the guard, measures how it arrives.
  Board A is optional: it sends extra WiFi where the router is far away. In the final build we used both boards, but Board B and the router alone also work.
  A moving body disturbs the WiFi, like a hand in water. The board first learns the empty room, then looks for slow changes, like a person, and not fast ones, like a fan.
- **A doorway sensor** (ultrasonic) tells us that somebody crossed the door.
- **Family phones.** The board knows which family phones are on the home WiFi. It noticed our phone going 2 of 2 times, and coming back once.
  In Auto mode the guard is made to turn on when the last phone has left (passed in our software tests).
- **A stranger's phone.** The board can often hear a phone in use nearby, even if it is not on our WiFi. A locked phone is mostly silent, so this is only a
  clue in the history and never starts the alarm. [Our test](phone-nearby-test.md).
- **The question.** "Someone came in and no family phone is here. Is it one of you?" The family answers on Telegram or in the app. After NO, or when
  nobody answers for 2 minutes and it keeps moving, the siren starts.
- **The Police Report.** We can't tell the police who it was. We can tell them exactly when, so they know which minutes of camera footage to look at.
- **The replay, like a video but without a camera.** The report plays the incident again, second by second: the room, the door and the WiFi.

| Board B, the guard | Board A, optional |
|---|---|
| <img src="images/board-b.jpg" alt="Board B: an ESP32 with the ultrasonic sensor and the buzzer on a breadboard" height="460"> | <img src="images/board-a.jpg" alt="Board A: a single ESP32 with only a USB cable" height="460"> |
| An ESP32, the ultrasonic door sensor and the buzzer. It listens, decides and sounds the siren | A second ESP32 with only a USB cable. It sends extra WiFi where the router is far away |

*Our real boards. In the final build we used both. Board B and the home router alone also work.*

## Does it work? One real run

19 December 2026, 9:26 PM. The real board, the real AWS, a real phone, and one of us as the thief. This is the run in our film.

![The WiFi signal of this run](images/real-alarm.svg)

| Time | What happened |
|---|---|
| 9:26:18 | The WiFi signal starts to rise while the door opens |
| 9:26:20 | The doorway sensor: somebody crossed the door |
| 9:26:21 | The board raises the question |
| 9:26:25 | AWS starts sending it to Telegram, with YES and NO buttons and a Hindi voice message |
| 9:26:33 | The signal reaches 44.8 times the empty room |
| 9:26:39 | NO on Telegram, and the siren starts in the same second |
| 9:26:54 | YES, and the siren stops |

On that day the real board asked us 13 times. After NO (4 times) or no reply (2 times) the siren started **6 of 6 times**. After YES it stayed quiet **6 of 6 times**. Once the board restarted while it was waiting, and that question got no answer. In the first run Board A, our second board, was not connected:
the home router and one board were enough. In our door test on 18 December, the router's WiFi alone saw all 4 entries.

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

![One real run in AWS Step Functions: ask the family, wait, NO, sound the alarm](images/step-functions-run.svg)

*One real alert in AWS, the one in our film. Step Functions asks the family, waits for the answer, and then sounds the alarm.*

We used the main idea of a blockchain (linked fingerprints) without running one: one family doesn't need a network of strangers to agree.
We changed an event in the real AWS, and the report noticed. On a test copy of AWS we also rebuilt every fingerprint to hide the change. The locked copy still gave it away.

**Built to grow.** There is no server of ours that could get too small: every part grows with the number of messages. So far it is made for one home.
For many homes, each login still has to be connected to its own home. Every record already carries its home's id, and each board may only use its own topics.

**What it costs.** Our measured use times the AWS list prices in Mumbai, without the free tier: about **17 US cents** for all our tests until 19 December, 7:50 PM.
One home, day and night, would be about **$8 a month** (our estimate, one message every second). Website hosting, sign-in and tax are not included.

## We show what failed, too

| What went wrong | What we did |
|---|---|
| Our first rule missed slow walking and a door opening (17 Dec) | Now the board learns the empty room first |
| We tried to measure the distance to a person with ultrasound. Clothes swallow the sound (18 Dec) | We use that sensor only for "the doorway was crossed" |
| 7 false movements in 30 minutes of empty room (18 Dec) | We raised the limit from 2× to 3×. The next day: 2, both from the optional Board A on a wall shared with the kitchen |
| After we moved the doorway sensor, it said "crossed" nearly all the time (19 Dec) | It learns its whole normal range, and corrects itself in about a minute |
| After YES the bot stayed quiet for 30 minutes and didn't say so. It looked broken (19 Dec) | Now it tells the family |

We also took the power away from the board: the family got a message 45 seconds after its last reading (tested once).
Every test is in [tests.md](tests.md).

**What it still can't do.** It misses a person who stands completely still. A pet, or a fan that is slowing down, can look like a person. It knows that something moved, not who or where:
the walking figure in the app is only a drawing, and the app says so. We tested it in one real room, mostly with one person. It's a student prototype, not a certified burglar alarm.

## What we learned

- **Test with new recordings.** Our first rule looked perfect on the data we built it from, and failed on the next recordings.
- **Fewer parts can be better.** We planned two boards. Our own test showed that the router and one board do the job.
- **An alarm needs words.** The board was right, but a silent bot or an unclear status made it look broken to the family.

## What's next

More rooms per home, many homes in one system, a battery, and longer tests in other homes: several family phones, Auto mode, the night guard, the message to the neighbour and fans.

## Team hoho_coders

- **Vishal Raj:** boards, wiring, testing, AWS and putting it together
- **Khushi (team lead):** the app's sign-in page, demo and Home screen, and the idea of the replay
- **Pradhiksha:** phone detection
- **Mounika:** the Telegram guide

## Tools and other people's work

- **AI tools:** Claude Code wrote much of the code. ChatGPT gave feedback on the idea.
- **The film:** the voice is Kokoro, an open source text-to-speech voice. The film was made with HyperFrames and FFmpeg.
- **Code:** ESP-IDF and esp-csi (Espressif), NumPy, pySerial, boto3, moto, paho-mqtt, React, Vite, three.js, and the Anek Latin font (Ek Type).
