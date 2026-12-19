# Our tests, also the failed ones

All in one real room, 17 to 19 December 2026. "×" means how many times the empty room. The recordings are in `sensing/recordings`.

## All tests in one table

| Test | Result |
|---|---|
| Fixed limit, new recordings (17 Dec) | **Failed**: missed slow walking and a door opening. We changed the rule so that the board learns the empty room first |
| New rule, locked before the test (17 Dec) | Saw slow walking, walking with the fan on, and the door. Quiet with only the fan running. **Missed** a person standing still. **False alert** from a fan slowing down |
| Measuring the distance to a person (18 Dec) | **Failed**: clothes swallow the sound. We now use that sensor only for "the doorway was crossed" |
| Coming in through the door, 4 times (18 Dec) | Doorway sensor 4 of 4, router WiFi 4 of 4 (14 to 20 times the empty room), **Board A's WiFi 0 of 4**. Where the router is weak, we depend on the doorway sensor |
| 30 minutes of empty room (18 Dec) | **Failed**: 7 short false movements. We raised the limit from 2x to 3x the empty room. In the same log, 3x was only reached for single seconds, and the rule needs 3 in a row |
| Fan or person, on our 17 Dec recordings | Walking looked like a person 100% of the time, only the fan looked like a fan 96%. The limit was chosen from the same recordings |
| Fan slowing down, with the new limit | **Still a false alert** |
| The whole chain on the real board and AWS (19 Dec) | 13 questions from 1:51 PM to 9:26 PM. 4 times NO and 2 times no reply: the siren started 6 of 6 times. 6 times YES: it stayed quiet 6 of 6 times. Once, at 5:52 PM, the board restarted while it was waiting, and that question got no answer. In one run the doorway sensor noticed at 5:04:08 PM and the family was asked 2 seconds later. One question was answered by a parent |
| Family phone on the home WiFi (19 Dec, one phone) | Went off the WiFi 2 times, and Board B noticed both, 15 minutes after it last saw the phone (last seen 2:37 PM, reported 2:52 PM; last seen 4:22 PM, reported 4:37 PM). It also noticed the phone coming back, at 3:45 PM. The guard was switched by hand that day, so turning on by itself is tested in software only |
| A phone in a pocket (19 Dec) | The phone was almost silent. The WiFi saw the walking person in all 20 readings we logged, at 4 to 18 times the empty room. [Details](phone-nearby-test.md) |
| Doorway sensor after it was moved (19 Dec) | **Failed**: two surfaces answered in turn and it said "crossed" nearly all the time. It now learns the whole normal range, and still sees 4 of 4 recorded entries. **Failed again** when somebody stood near the door while it learned: it then said "crossed" for half an hour. Now it corrects itself in about a minute |
| 30 minutes of empty room again, 3x limit, read through AWS (19 Dec) | **2 short false movements**, down from 7. Both came from the optional Board A, which hung on a wall shared with the kitchen: WiFi passes through walls. The router's signal was above 3x for 3 single seconds only, so alone it would not have reported movement. The doorway sensor had 0 false crossings |
| Telegram (19 Dec) | The question and the Hindi voice message reached a real phone. The neighbour message is not tested yet |
| Power cut (19 Dec) | We took the power away from Board B. 45 seconds after its last reading, Telegram said that the home device is offline. One test |

## The detection rule

1. Learn the room while it is empty, for 20 seconds.
2. Over the last 5 seconds, compare slow changes (0.3 to 3 Hz, like a person) and fast changes (8 to 20 Hz, like a fan) with the empty room.
3. Report movement if the slow changes are at least 3 times the empty room and stand out from the fast ones, for 3 seconds in a row. For 10 seconds after somebody crosses the doorway, 2 times is enough.

Each WiFi signal (the router, and Board A if it is there) is scored separately. Movement in either one counts.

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
