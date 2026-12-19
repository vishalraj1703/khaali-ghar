# Who is home

This part of Khaali Ghar tells the system whether family phones are at home, and which devices on the home WiFi are unknown.

- A family phone is **home** while it was seen on the home WiFi in the last 15 minutes.
- When every family phone has been away for 15 minutes, the guard can turn ON (`family_left`).
- When a family phone comes back, `family_home` is printed at the next check.
- A device on the home WiFi that is neither a family phone nor one of the home's own devices is **unknown**. If its address is a phone-style private address, or its name looks like a phone, it is marked "likely a phone".

This folder is the laptop version in Python, with no extra libraries. The same rules also run on Board B, so no
laptop is needed at home: `firmware/receiver/main/presence.c`. Board B asks every address on the home WiFi in turn,
and counts any packet from a family phone as "seen". The phone addresses for Board B are in `family_phones.h` in the
private folder, made by `firmware/set-phones.ps1`.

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

The real tests, on Board B with one family phone, 19 December 2026:

| Test | Result |
|---|---|
| The phone goes off the home WiFi: "away" after 15 minutes | **Worked 2 of 2 times.** Last seen 2:37:38 PM, reported 2:52:37 PM. Last seen 4:22:11 PM, reported 4:37:10 PM |
| The phone comes back: "home" again | **Worked once**, at 3:45 PM. We did not measure how many seconds it took |
| The guard turns on by itself when the last phone has left | Software test only. At home we switched it by hand |
| Screen locked for 20 minutes, lying still: stays "home" the whole time | Not run yet |
| Two phones, one leaves: `anyFamilyHome` stays true | Not run yet |
| A device the system doesn't know joins the WiFi: reported as unknown | Not run yet |

The laptop version was not tested this way. Still to check there: that Windows doesn't keep answering from its memory of old addresses after the phone has left.

## Limits

- It only sees devices **on our WiFi**. A stranger's phone that never joins our WiFi is not seen. We do not claim to detect phones that are only nearby, because phones use random addresses for that.
- A family phone that is switched off, or has WiFi off, looks "away".
- The `arp` source needs a Windows laptop left at home on the WiFi. Board B does not. Board B also reports unknown devices once the family has tapped "These are all ours" in the app; that part is not tested yet.
- The `router` source supports only our Airtel AOT-4221SR, and logging in may log out someone using the router's web page.

## Privacy

Phone addresses and passwords are personal data. They stay in `presence.json` in the private folder, which is never committed. `devices` shows full addresses on your own screen, so don't share screenshots of it. `check` and `watch` hide them.

## Phones that are not on our WiFi

The `nearby` folder is an experiment by Pradhiksha, with WiFi and Bluetooth. The Bluetooth part is not used: it needs more memory
than Board B has left. Board B has a simpler WiFi-only version, used as a clue and never as an alarm: [the test](../docs/phone-nearby-test.md).
