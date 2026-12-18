# Video script (2 min 40 s, the limit is 3 minutes)

The boards run from phone chargers. **No laptop in the room.** Hold the phone sideways, film by day or with all lights on.
Record the voice afterwards, in a quiet room. Speak slowly.

| Time | What we see | What we say |
|---|---|---|
| 0:00 | Family locks the door and leaves with bags | "In wedding season our whole family travels. The house is empty for days. If somebody comes in, we find out when we are back." |
| 0:12 | Empty room, slowly moving. Title: KHAALI GHAR | "This is Khaali Ghar. It guards an empty home with no camera and no microphone." |
| 0:20 | Close-up of Board A, the router, Board B | "These two small boards and the home router fill the room with WiFi. When a body moves, the WiFi changes." |
| 0:32 | Phone: Room tab, somebody walks, the waves shake and turn red. Film room and phone together | "This is live. Green is quiet. Now someone walks. The figure is only a drawing. We know that something moved, not who or where, and we never film." |
| 0:46 | Phone: "Set up your room": a finger moves the bed and the door, then 3D | "Another home? Arrange your own room, and the board learns how it feels when it's empty." |
| 0:54 | Phone: Family tab, then "Guard ON" | "When the last family phone leaves the WiFi, the guard turns on by itself." |
| 1:02 | "Thief" (a friend) opens the door slowly. The phone in another place shows the question | "Someone comes in. No family phone is here. So it asks us first: is it one of you?" |
| 1:15 | Finger presses NO. Cut to the room: buzzer sounds, the "thief" runs out | "We say NO. The alarm sounds at home, and our neighbour gets a message: check from outside, don't go in." |
| 1:28 | Neighbour's phone with the Telegram message | (let the buzzer and the message speak) |
| 1:35 | AWS console: IoT Core test client with messages coming in | "Behind this is AWS. IoT Core receives the board over an encrypted line. If someone cuts the power, AWS notices." |
| 1:47 | Step Functions graph turning green, step by step | "Step Functions asks the family, waits two minutes, and decides. Nothing here is a server we must look after, so it can grow with more homes." |
| 1:58 | DynamoDB events, then the S3 object with its lock | "Every event is linked to the one before, like in a blockchain, and a locked copy is kept in S3." |
| 2:08 | Edit one event in DynamoDB. App: "Record changed" | "If somebody changes the record, we see it." |
| 2:16 | Police Report, tap Share | "We can't tell the police who it was. We can tell them exactly when." |
| 2:24 | Text: our tests, "7 false alarms in 30 minutes, fixed" | "We tested it honestly. It failed, we fixed it, and we show both. It can still miss a person who stands still." |
| 2:34 | Family comes home, phone joins, "Guard OFF" | "Khaali Ghar. Your home is empty, not alone." |

## Before filming

- [ ] The walking test and the new empty room test are done. If a result is bad, change the line at 2:24 to the truth.
- [ ] Guard on "Automatic" and the family phones are listed. The guard turns on about 15 minutes after the last phone left, so start that shot early or press "Always on".
- [ ] Put the edited event back after the shot at 2:08, or film that shot last.
- [ ] Nothing private on screen: WiFi name and password, phone addresses, mail address, AWS account number, the bot token, house number, faces of people who didn't agree.
- [ ] Only use real results. If we use "Simulate movement", write "simulated" on the screen.
- [ ] No music we don't have the right to use.
- [ ] Upload to YouTube, then open the link in a private window to check that others can see it.
