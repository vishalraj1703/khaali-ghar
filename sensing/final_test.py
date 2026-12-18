"""The final test, voice guided, about 45 minutes: both WiFi links (our sender and the router), the doorway sensor,
the buzzer, Night mode and Away mode. The board decides everything; the laptop only records and speaks.
usage: python sensing/final_test.py [COM port]      "empty" = only part 1, "rest" = parts 2 to 4 (nobody may have gone
through the door in the last 5 minutes), "quick" = a short silent check of this program

Pass marks, set before the test:
 1 empty room, 30 minutes: no "movement"
 2 night, someone comes in: question, then the buzzer about 60 s later
 3 two normal and two slow entries: movement seen each time (doorway and each WiFi link are listed separately)
 4 away, someone walks around and nobody answers: question, then the buzzer about 120 s later
"""
import ctypes, json, os, subprocess, sys, time
import serial

PORT = next((a for a in sys.argv[1:] if a.upper().startswith("COM")), "COM4")
QUICK = "quick" in sys.argv
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "recordings", "final_test_quick.json" if QUICK else "final_test_empty.json" if "empty" in sys.argv else "final_test.json")
ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)          # keep the laptop awake
s = serial.Serial(); s.port, s.baudrate, s.timeout = PORT, 921600, .5; s.dtr = s.rts = False; s.open()
data, results, t0 = {}, [], time.time()


def say(text, n=2, wait=True):
    """wait=False: the voice speaks while we already record, so a quick entry is not missed."""
    print(f"[{(time.time() - t0) / 60:4.1f} min] {text}", flush=True)
    if not QUICK:
        p = subprocess.Popen(["powershell", "-NoProfile", "-Command", "Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
                        "$s.Volume=100;$s.Rate=-2;" + f"$s.Speak('{text}');" * n])
        if wait: p.wait()


def record(name, seconds, stop=None):
    """Save the board's lines. `stop` ends the part early."""
    if QUICK: seconds = min(seconds, 6)
    s.reset_input_buffer(); s.readline()
    start, rows, events = time.time(), [], []
    data[name] = {"rows": rows, "events": events}
    while time.time() - start < seconds:
        line, t = s.readline().decode("ascii", "replace").strip(), round(time.time() - start, 1)
        try:
            if line.startswith("J,"):
                j = json.loads(line[2:]); rows.append([t, j["state"], j["level"], j["links"].get("A", {}).get("level"), j["links"].get("R", {}).get("level"), j["doorway"], j["alert"], j["learning"]])
            elif line.startswith("E,"):
                e = json.loads(line[2:]); events.append([t, e["kind"], e["text"]])
        except (ValueError, KeyError):
            continue
        if stop and stop(rows, events): break
        if len(rows) % 120 == 119: save()
    save()
    if not rows:
        say("The test has stopped. The board is not answering", 1); sys.exit("no data from the board")
    return rows, events


def save():
    with open(OUT, "w") as f: json.dump({"columns": ["s", "state", "level", "A", "R", "doorway", "alert", "learning"], "parts": data, "results": results}, f)


def first(rows, hit): return next((r[0] for r in rows if hit(r)), None)
def at(t): return "no" if t is None else f"{t:.1f} s"


def result(ok, text):
    results.append([ok, text]); save(); print(("PASS  " if ok else "FAIL  ") + text, flush=True)


def learn():
    s.write(b"l"); record("learn", 60, lambda r, e: len(r) > 4 and not r[-1][7])


def intruder(name, wait):
    """Someone comes in, nobody answers. Stops the buzzer after 5 seconds."""
    rows, events = record(name, wait + 90, lambda r, e: any(k == "alarm" for _, k, _ in e))
    asked, alarm = (next((t for t, k, _ in events if k == want), None) for want in ("alert_sent", "alarm"))
    if alarm is not None: record(name + "_buzzer", 5)
    s.write(b"y"); time.sleep(1); s.write(b"h")
    ok = asked is not None and alarm is not None and abs(alarm - asked - wait) < 5
    result(ok, f"{name}: question after {at(asked)}, buzzer after {at(alarm)}")


s.write(b"h")
record("start", 5)
if "rest" in sys.argv:
    learn()
else:
    say("Final test. Please go out of the room now, and keep the door as it normally is. The empty room test starts in three minutes.")
    time.sleep(2 if QUICK else 170); learn()
    rows, _ = record("empty", 1800)
    bad = sum(r[1] == "movement" for r in rows)
    result(bad == 0, f"empty room for {rows[-1][0] / 60:.1f} min: {bad} s of false movement, {sum(r[1] == 'checking' for r in rows)} s checking, {sum(r[5] == 'crossed' for r in rows)} s doorway crossed, highest level {max(r[2] for r in rows)}")
    if "empty" in sys.argv:
        say("The empty room test is finished. You can come in now.", 3); sys.exit()

s.write(b"n"); say("Stand outside the door and wait. Do not come in yet.", 3); record("pause", 45)
say("Night test. Come in now, and walk around for one and a half minutes, until the buzzer stops.", wait=False)
intruder("night", 60)

say("Very good. Go out now, and wait outside for the next number."); record("pause2", 45); learn()
for i, how in enumerate(("Come in now like normal, walk to the bed, then go out",) * 2 + ("Come in now very slowly, like a thief, walk slowly to the bed, then go out",) * 2, 1):
    say(f"Number {i}. {how}.", wait=False)
    slow = i > 2
    rows, _ = record(f"entry{i}", 65 if slow else 45)
    seen = first(rows, lambda r: r[1] == "movement")
    link = lambda c: f"{max(r[c] or 0 for r in rows):.1f}x"
    result(seen is not None, f"entry {i} {'slow' if slow else 'normal'}: movement after {at(seen)}, doorway after {at(first(rows, lambda r: r[5] == 'crossed'))}, highest: our sender {link(3)}, router {link(4)}")
    if i < 4: say("Wait outside."); record(f"gap{i}", 20)

s.write(b"a"); say("Last part. Stay outside for two minutes. The guard is turning on."); record("arming", 110)
say("Come in now, and keep walking around for two and a half minutes, until the buzzer stops.", wait=False)
intruder("away", 120)
say("The final test is finished. Thank you. You can stay in the room now.")
print("\n".join(("PASS  " if ok else "FAIL  ") + t for ok, t in results)); print(f"{sum(o for o, _ in results)} of {len(results)} passed")
