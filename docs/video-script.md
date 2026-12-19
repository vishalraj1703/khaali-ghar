# Video script (about 2 min 20 s, the limit is 3 minutes)

Board B runs from a phone charger. Board A is not used. **No laptop in the room.** Hold the phone sideways, all lights on.
Record the voice afterwards, in a quiet room. Speak slowly. **Nine shots only.**

| # | Time | What we see | What we say |
|---|---|---|---|
| 1 | 0:00 | Family locks the door and leaves with bags | "Our whole family travels. The house is empty for days." |
| 2 | 0:05 | **One shot, no cut:** a friend opens the door and walks in. The phone in the same picture changes to "Is it one of you?" | (silence) |
| 3 | 0:14 | Thumb presses NO. The buzzer sounds, the friend runs out | (let the buzzer speak) |
| 4 | 0:22 | Title: KHAALI GHAR | "Khaali Ghar. It guards an empty home with no camera and no microphone." |
| 5 | 0:30 | The router and Board B. Then the phone: Room tab while somebody walks | "One small board, and the WiFi you already have. When a body moves, the WiFi changes. The figure is only a drawing: we know that something moved, not who or where." |
| 6 | 0:50 | AWS console: IoT Core messages coming in, then the Step Functions graph turning green | "Behind this is AWS. IoT Core receives the board. Step Functions asks the family and waits two minutes. If nobody answers and it keeps moving, the alarm sounds." |
| 7 | 1:15 | Telegram on a parent's phone, with the Hindi voice. Then the neighbour's message | "Not everyone at home reads English, so Amazon Polly speaks Hindi. The neighbour is asked to check from outside, and not go in." |
| 8 | 1:35 | Police Report: press Play on the replay for a few seconds. Change one event in DynamoDB, the app says "Record changed" | "We can't tell the police who it was. We can tell them exactly when. A locked copy in S3 shows if somebody changes the record." |
| 9 | 1:55 | The app: How, "Our real test". Then the family comes home | "We tested it and show our failures too. It saw all four entries. It gave seven false movements in an empty room, so we changed it. It can miss a person who stands still. Khaali Ghar. Your home is empty, not alone." |

**If Board B with AWS does not work by tonight:** film the board with its buzzer, then the app with "Simulate movement", and write **"replay of recorded signals"** on the screen.
**If Telegram is not ready:** leave out shot 7.

## Before filming

- [ ] Do the full alarm once without filming.
- [ ] The new empty room test is done. Say its real result in shot 9, also if it is bad.
- [ ] Turn the Guard switch ON in the app, so you don't have to wait 15 minutes.
- [ ] Put the changed event back after shot 8, or film that shot last.
- [ ] Nothing private on screen: WiFi name and password, phone addresses, mail address, AWS account number, the bot token, house number, faces of people who didn't agree.
- [ ] If anything is simulated, write it on the screen.
- [ ] No music we don't have the right to use.
- [ ] Upload to YouTube, then open the link in a private window to check that others can see it.
