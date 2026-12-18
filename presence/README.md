# Who is home

This part of Khaali Ghar tells the system whether family phones are at home, and which devices on the home WiFi are unknown.

- A family phone is **home** while it was seen on the home WiFi in the last 15 minutes.
- When every family phone has been away for 15 minutes, the guard can turn ON (`family_left`).
- When a family phone comes back, `family_home` is printed at the next check.
- A device on the home WiFi that is neither a family phone nor one of the home's own devices is **unknown**. If its address is a phone-style private address, or its name looks like a phone, it is marked "likely a phone".

It is a laptop prototype in Python, with no extra libraries. The final version is meant to run on Board B.

## How it finds the devices

Two ways, chosen by `"source"` in the settings:

| Source | How | Needs |
|---|---|---|
| `arp` (default) | The laptop asks every address on the home WiFi "who are you?" (ARP). A locked, sleeping phone usually still answers, because its WiFi chip replies for it. One check takes about 20 seconds. | A Windows laptop on the home WiFi |
| `router` | Reads the list of connected devices from our Airtel fibre router (model AOT-4221SR), the same way the router's web page does. | The router's admin user name and password |

## Output

The same format as the boards, AWS, the app and Telegram:

```json
{ "anyFamilyHome": true,
  "people": [ { "name": "Asha", "home": true, "lastSeen": "2026-12-18T21:42:05+05:30" } ],
  "unknownDevices": 0 }
```

`python presence/run.py watch --json` prints it after every check, on a line starting with `P,`.

## Set up

1. Make a private folder **outside this repo**, for example `C:\Users\<you>\khaali-ghar-private`. If you use another folder, set the environment variable `KG_PRIVATE` to it.
2. Copy `presence/presence.example.json` into that folder as `presence.json`. For `"source": "arp"` the router password is not used.
3. On each family phone, make sure it keeps **one fixed address on the home WiFi**:
   - iPhone: Settings > Wi-Fi > (i) next to the home WiFi > Private Wi-Fi Address: **Fixed** (or turn off Rotate Wi-Fi Address).
   - Android: Settings > Wi-Fi > the home WiFi > Privacy: "Use randomised MAC" is fine, because it stays the same for one network. Don't use "non-persistent" random MAC.
4. Find each phone's address in the same WiFi details screen on the phone. Put the addresses under `family` in `presence.json`.
5. With the family phones listed, run `python presence/run.py learn`. It saves everything else on the WiFi now (TV, boards, laptops) as the home's own devices. A sleeping device may not answer, so run `learn` two or three times. Remove any guest's device from the list afterwards.

## Commands

| Command | What it does |
|---|---|
| `python presence/run.py devices` | Lists what is on the WiFi now, and who or what each device is |
| `python presence/run.py learn` | Saves the devices on the WiFi now, except family phones, as the home's own |
| `python presence/run.py watch` | Checks about every 45 seconds and prints who is home, and any unknown device that joins |
| `python presence/run.py check` | Router source only: shows the router's raw field names, with addresses and names hidden |
| `python presence/test_tracker.py` | Tests the home/away rules with made-up phones and a fake clock, no network needed |

## Tests

The rules pass the 8 offline tests in `test_tracker.py`.

First look at the home WiFi, 18 December 2026, from a laptop:

| What | Result |
|---|---|
| ARP, first scan | 7 devices answered, 5 with phone-style private addresses, in 14 seconds |
| ARP, a few minutes later | Only 3 of those devices answered |
| Device names | The router gives no names, so devices are listed by address only |
| Router source | The secure connection and the login request work, but the login was refused: we don't have the right admin password yet |

So sleeping devices don't answer every check. That is why a phone counts as away only after 15 minutes without any answer.

The real tests with phones:

| Test | Result |
|---|---|
| 1. Phone on the home WiFi, screen locked for 20 minutes, lying still: stays "home" the whole time | Not run yet |
| 2. Walk away with the phone, out of WiFi range: "away" after the timeout, with `lastSeen` correct | Not run yet |
| 3. Come back: "home" again, and how many seconds it took | Not run yet |
| 4. Two phones, one leaves: `anyFamilyHome` stays true | Not run yet |
| 5. A device the system doesn't know joins the WiFi: reported as unknown | Not run yet |

Test 2 also checks that Windows doesn't keep answering from its memory of old addresses after the phone has left.

## Limits

- It only sees devices **on our WiFi**. A stranger's phone that never joins our WiFi is not seen. We do not claim to detect phones that are only nearby, because phones use random addresses for that.
- A family phone that is switched off, or has WiFi off, looks "away".
- The `arp` source needs a Windows laptop left at home on the WiFi. The final version should run on Board B.
- The `router` source supports only our Airtel AOT-4221SR, and logging in may log out someone using the router's web page.

## Nearby phones not on our WiFi (experimental)

A phone with WiFi on keeps sending "is my network here?" packets, and most phones with Bluetooth on send Bluetooth advertisements. Board B can hear both, even from a phone that never joins our WiFi. `firmware/receiver/main/nearby.c` listens on Board B, and `presence/nearby.py` reads and sums up what it heard every 5 seconds:

```
21:42:05  WiFi search: 1 near (1 kinds), 4 far | Bluetooth phone-like: 2 near (Apple 1, Samsung 1), 6 far | strongest -52 dBm
```

**What it can and cannot say:**

- Phones use **random addresses that change** for these signals. So it says "phone-like signals near Board B", not which phone, and not exactly how many.
- **Neighbours' and passers-by's phones are heard too.** "Near" only means a strong signal (default -65 dBm or stronger), which must be tuned in each home.
- A locked phone sends few signals. A phone with WiFi and Bluetooth off sends none.
- It is never an alarm by itself. It only adds weight to a movement alert.

**Connect it to Board B.** These are changes to the receiver's existing files, for the team to make:

1. `firmware/receiver/main/CMakeLists.txt`: add `nearby.c` to `SRCS`.
2. `firmware/receiver/main/main.c`: add `#include "nearby.h"`, and call `nearby_start();` right after `esp_wifi_set_promiscuous(true)`.
3. `firmware/receiver/sdkconfig.defaults`: turn on Bluetooth with only the listening role:
   ```
   CONFIG_BT_ENABLED=y
   CONFIG_BT_NIMBLE_ENABLED=y
   CONFIG_BT_NIMBLE_ROLE_OBSERVER=y
   CONFIG_BT_NIMBLE_ROLE_CENTRAL=n
   CONFIG_BT_NIMBLE_ROLE_PERIPHERAL=n
   CONFIG_BT_NIMBLE_ROLE_BROADCASTER=n
   ```
   Then delete `sdkconfig` and build again, so the new settings are used.

Then run `pip install pyserial` and `python presence/nearby.py COM4`, with Board B's port. Only one program can use the port at a time.

**Risks to check first.** WiFi and Bluetooth share one radio on the ESP32. Bluetooth listens only 30 ms each second, but the movement sensing may lose some packets. Compare Board B's `S,...dropped=` lines and the packet rates from `sensing/capture2.py` with and without `nearby_start()`. `capture2.py` also counts the new `N,` lines as "bad" lines; that is harmless.

**Tests to run:**

| Test | Result |
|---|---|
| Firmware builds with ESP-IDF 5.5 | Not run yet: written without ESP-IDF on this laptop |
| Movement sensing packet rates, with and without nearby | Not run yet |
| Empty room, all family phones out: what "near" counts are normal (neighbours) | Not run yet |
| A phone NOT on our WiFi, screen on, carried into the room | Not run yet |
| Same phone, screen locked, 10 minutes | Not run yet |
| Same phone with WiFi off but Bluetooth on, and with both off | Not run yet |

## Privacy

Phone addresses and passwords are personal data. They stay in `presence.json` in the private folder, which is never committed. `devices` shows full addresses on your own screen, so don't share screenshots of it. `check` and `watch` hide them.
