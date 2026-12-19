# The Telegram bot

The family doesn't need to keep our app open. The bot **@khaali_ghar_hoho_bot** sends the question to their phones, with buttons
and a Hindi voice message.

## What happens when somebody comes in

1. Board B notices the door or the movement and tells AWS.
2. The family gets: "Someone came in and no family phone is here. Is it one of you?" with the buttons **YES, it's us** and **NO**,
   and the same question as a Hindi voice message (Amazon Polly).
3. **YES:** no alarm, and no new question for 30 minutes.
4. **NO**, or no reply in 2 minutes while it keeps moving: the buzzer sounds, and the trusted neighbour is asked to check
   **from outside** and not to go in.
5. If Board B loses power, the family gets "Home device is offline".

## Commands

| Command | What it does |
|---|---|
| `/status` | Says if anything moves now, and if the guard is on |
| `/on` | Turns the guard on. It starts in about a minute, so leave the room |
| `/off` | Turns the guard off until you turn it on again |
| `/auto` | The guard turns on by itself when all family phones have left |
| `/expecting 60` | No questions for 60 minutes, for example when a guest comes (1 to 600) |

## How it is kept safe

- Only the family chats chosen during setup can use the commands and buttons. The neighbour gets messages only.
- The bot's token is stored encrypted in AWS (SSM Parameter Store). It is never in our code or on GitHub.
- AWS accepts only messages that carry a secret which Telegram sends with each one.

## What we tested (19 December 2026)

With the real Board B, the real AWS and one family phone:

| What we tried | Result |
|---|---|
| `/status` and `/on` | Both answered, and the guard turned on |
| Somebody comes in through the door | The board raised the question 2 seconds after the doorway sensor noticed, and AWS started sending it 4 seconds later |
| Hindi voice message | Arrived after the question, 9 seconds long, and again when the alarm started |
| YES | No alarm, and the bot says that it won't ask again for 30 minutes |
| NO, in the 9:26 PM test of our film | The siren started in the same second, 18 seconds after the question |
| Taking the power away from Board B | "Home device is offline" 45 seconds after its last reading |

## What went wrong on the way

- After YES, nobody was asked for 30 minutes, and the bot didn't say so. It looked broken. Now it tells the family.
- `/status` said "Guard: home", which nobody understood. Now it says "Guard is off".

## Next tests

- The message to the neighbour
- More than one family phone
