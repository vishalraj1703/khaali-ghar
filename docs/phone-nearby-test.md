# Can we notice a stranger's phone?

Test on 19 December 2026, with the real Board B in one room and one phone that was not on our WiFi.
Board B counted "looking for WiFi" signals (probe requests) and the strongest one in each 5 seconds. It keeps no phone address.

| The phone, near the board | Signals per minute | 5-second windows with a strong signal (-55 dBm or more) |
|---|---|---|
| Normal room, 26 minutes | 6 | 6 of 318 |
| WiFi off, 2 minutes | 10 | 0 of 23 |
| WiFi page open, 2 minutes | 145 | 13 of 23 |
| Scrolling, 1.5 minutes | 89 | 9 of 18 |
| Torch on, walking, 1.5 minutes | 54 | 7 of 19 |
| Locked, on the table, 3 minutes | 27 | 5 of 37 |
| Locked, in a pocket, walking, 5 minutes | 19 | 2 of 61 |

**What we learned.** A phone in use is noticed. A locked phone mostly is not. In the same 5 pocket minutes, the WiFi movement
sensing saw the person in all 20 readings we logged, at 4 to 18 times the normal level. So the body is the proof and the phone is only a clue.

**The rule on Board B.** "A phone in use was heard close to the board" is written in the history when the guard is in Away mode,
someone moved in the last minute, and at least 4 of the last 12 windows had a strong signal. It never starts a question or the alarm.

**Limits.** We chose the rule from this same data, so it still needs a new test. It can't say whose phone it is.
A neighbour's phone behind a thin wall may also sound close. A phone with WiFi off is not heard, and the board can't hear mobile data.
