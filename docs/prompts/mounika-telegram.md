I'm building the Telegram alerts for our Winter Hacks 2026 project, "Khaali Ghar". Please build it with me step by step. Explain briefly what you do, and keep the code simple enough for teammates to review.

## The project

Khaali Ghar guards an empty home with no camera and no microphone. When a family travels, two ESP32 boards sense movement through changes in the WiFi signal. The system then asks the family: "Movement at home. Is it one of you?"

- They press YES: no alarm.
- They press NO, or don't reply within 2 minutes while movement continues: a buzzer sounds at home and a trusted neighbour gets a message.

The cloud part runs on AWS (IoT Core, Lambda, Step Functions, DynamoDB). A teammate is building the phone app. **My job is Telegram:** it is the backup way to reach the family when the app is closed, and the only way we reach the neighbour, who doesn't install our app.

Repo: https://github.com/vishalraj1703/khaali-ghar

## What to build

Python 3.12, in an `alerts/` folder at the top of the repo. Use plain HTTPS calls to the Telegram Bot API (the `requests` library), not a big bot framework, because this code will later run inside an **AWS Lambda function** with a **webhook**, not a long-running program.

Structure:

- `alerts/telegram.py`: small functions that only talk to Telegram: `send_message`, `send_question` (with inline YES/NO buttons), `edit_message` (to replace the buttons with the answer), `answer_button`.
- `alerts/messages.py`: the texts below, in one place.
- `alerts/handler.py`: two entry points shaped like Lambda handlers:
  - `on_event(event)`: called with a home event (format below) and sends the right messages.
  - `on_telegram_update(update)`: called with what Telegram sends when someone presses a button or types a command. It turns a button press into an answer `{"alertId": ..., "answer": "yes" | "no", "by": "<first name>"}` and passes it to `answer_alert(...)`, which for now just prints it. Later it will resume the AWS Step Function.
- `alerts/local_test.py`: runs everything on my laptop with **long polling** (`getUpdates`), plus a menu to fire sample events, so I can test without AWS.
- `alerts/README.md`: how to create the bot, run the local test, and which AI tools were used.

## Messages

Simple English, short, one emoji at the start at most.

| Event | Who | Message |
|---|---|---|
| `alert_sent` | family | "Movement at home. Is it one of you?" with YES / NO buttons, and "No reply in 2 minutes means NO." |
| `answered_yes` | family | "OK, <name> said it's family. No alarm." (replace the buttons) |
| `answered_no` / `no_answer` | family | "Alarm is ON at home. Your neighbour has been told." |
| `alarm` + `neighbour_told` | neighbour | "<Family name>'s home is empty and movement was detected. Please check from outside. Don't go in. If anything looks wrong, call 112." |
| `family_home` during an alert | family | "A family phone is back home. Buzzer paused. Is everything OK?" with YES / NO buttons |
| `offline` | family | "Home device is offline. Maybe a power cut or WiFi is down." |
| `online` | family | "Home device is back online." |
| `armed` / `disarmed` | family | "Guard is ON. Everyone has left." / "Guard is OFF." |

Commands the family can type: `/status` (last known state), `/expecting 60` (pause alerts for 60 minutes because someone is expected), `/on`, `/off`. For now these call stub functions that print.

## The shared data format (important)

The boards, AWS, the app and Telegram all use these exact names.

```python
# A home event, newest first in history
{
  "id": "evt-123",
  "ts": "2026-12-18T21:42:05+05:30",
  "kind": "alert_sent",   # movement | alert_sent | answered_yes | answered_no | no_answer | alarm |
                          # neighbour_told | armed | disarmed | family_left | family_home |
                          # offline | online | simulated
  "text": "Movement at home",
  "alertId": "alert-7"    # present for events that belong to an alert
}
```

The button's `callback_data` must be short (Telegram allows 64 bytes), for example `"a:alert-7:yes"`.

## Rules

- **The bot token is a secret.** Read it from an environment variable `TELEGRAM_BOT_TOKEN`, and the chat IDs from `FAMILY_CHAT_IDS` and `NEIGHBOUR_CHAT_ID`. Keep them in a `.env` file that is **never committed** (it is already in `.gitignore`). Never paste the token in chat, in the code, in a screenshot or in the group.
- Only accept button presses and commands from the family chat IDs. Ignore everyone else.
- The same button pressed twice, or pressed after the alert ended, must not change anything. Reply "This alert is already closed."
- Never claim more than we know. We detect **movement**, not a thief or a person. Don't say "intruder".
- Use made-up names in samples. No real phone numbers or addresses.

## How to work

1. Create a bot with @BotFather and test with your own Telegram first. Use a small test group as "family".
2. Work on a git branch called `telegram`. Make small commits. We will review and merge it.
3. First goal (by tonight): `local_test.py` sends the YES/NO question and prints the answer when a button is pressed.
4. Then: all the messages above, the commands, and the neighbour message.
5. Later, together with the team: move it into AWS Lambda with a webhook.
