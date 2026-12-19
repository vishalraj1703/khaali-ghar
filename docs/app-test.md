# The replay, and how we tested the app

The replay was Khushi's idea. This page was written with Claude Code.

## Why a replay

The Police Report had only a list of times. The idea: play the whole incident again, from start to end, like a video clip,
but made from the sensor signals and not from a camera.

## What the replay shows

- The room, and whether something moved in that second
- The signal: door sensor, person, fan, and a phone in use close by
- The exact time, and what happened then: question, answer, alarm

It starts 15 seconds before the question and ends when the movement stops, after 10 minutes at most. It shows that something
moved, not who it was or where.

## How to test it

1. Open https://main.d36blatdj0lq6j.amplifyapp.com/?demo#room
2. Press **Simulate movement**, then **NO**, then **It was us, stop the alarm**
3. Wait 30 seconds
4. Open **History**, open the newest report and press **Play**

The demo plays recorded signals from our real door test.

## What we tested (19 December 2026)

**The demo, in a laptop browser set to a phone size (375 pixels wide)**

| Step | Result |
|---|---|
| All 7 pages fit the width | Yes |
| The question appears after "Simulate movement" | Yes |
| NO starts the alarm screen | Yes |
| The report opens and the replay plays | Yes |
| "Exit demo" goes back to the sign-in page | Yes |

**A real alarm at home, 5:04 PM:** AWS saved all 153 seconds of it, from 5:03:55 to 5:06:27 PM, with none missing.

## What went wrong on the way

- The first version put the graph below the room, so both did not fit on one laptop screen. Now they are side by side.
- Alarms from before the replay was built have no replay, because their seconds were not saved.

## Not tested yet

- The replay on different real phones and browsers
