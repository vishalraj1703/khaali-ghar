"""Experimental: phone-like WiFi and Bluetooth signals near Board B, including phones NOT on our WiFi.

usage: python presence/nearby.py PORT [--near -65]
  PORT    Board B's serial port, for example COM4. Close any other program using it first.
  --near  signals at least this strong (in dBm) count as "near". Default -65. Tune it in your home.

Board B (firmware/receiver/main/nearby.c) prints what it heard every 5 seconds. Phones use random,
changing addresses for these signals, so this says "phone-like signals nearby", never which phone or
how many for sure. Neighbours' phones are heard too. Use it only to add weight to a movement alert.
"""
import sys
from collections import Counter
from datetime import datetime

MAKERS = {0x004C: "Apple", 0x0075: "Samsung", 0x00E0: "Google", 0x0006: "Microsoft"}
PHONE_MAKERS = {0x004C, 0x0075, 0x00E0}
PRIVATE_BLE = 1  # Bluetooth address kind that phones use (see addr_kind in nearby.c)


def parse(line):
    """One 'N,...' line from Board B -> a dict, or None for any other line."""
    p = line.strip().split(",")
    if len(p) == 4 and p[:2] == ["N", "end"]:
        return {"end": True, "dropped": int(p[3])}
    if len(p) != 7 or p[0] != "N" or p[1] not in ("W", "B"):
        return None
    try:
        return {"kind": p[1], "rssi": int(p[2]), "count": int(p[3]), "addr": p[4],
                "flag": int(p[5]), "extra": int(p[6], 16)}
    except ValueError:
        return None


def phone_like(s):
    if s["kind"] == "W":
        return True  # only phones, tablets and laptops send these searches
    return s["flag"] == PRIVATE_BLE or s["extra"] in PHONE_MAKERS


def summary(sources, near):
    """What one 5-second window heard, as one line of text."""
    strong_w = [s for s in sources if s["kind"] == "W" and s["rssi"] >= near]
    far_w = sum(1 for s in sources if s["kind"] == "W" and s["rssi"] < near)
    groups = len({s["extra"] for s in strong_w})  # same capabilities -> probably the same device
    ble = [s for s in sources if s["kind"] == "B" and phone_like(s)]
    strong_b = [s for s in ble if s["rssi"] >= near]
    makers = Counter(MAKERS.get(s["extra"], "unknown maker") for s in strong_b)
    best = max((s["rssi"] for s in sources if phone_like(s)), default=None)
    return (f"WiFi search: {len(strong_w)} near ({groups} kinds), {far_w} far | "
            f"Bluetooth phone-like: {len(strong_b)} near"
            + (f" ({', '.join(f'{k} {v}' for k, v in makers.most_common())})" if makers else "")
            + f", {len(ble) - len(strong_b)} far | strongest {best if best is not None else '-'} dBm")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    near = int(sys.argv[sys.argv.index("--near") + 1]) if "--near" in sys.argv else -65
    import serial  # pyserial, only needed here
    s = serial.Serial()
    s.port, s.baudrate, s.timeout, s.dtr, s.rts = sys.argv[1], 921600, 1, False, False
    s.open()
    print(f"Experimental. 'near' means stronger than {near} dBm. Neighbours' phones may count. Ctrl+C to stop.")
    window = []
    try:
        while True:
            line = s.readline().decode("ascii", "replace")
            if line.startswith("S,nearby_"):
                print("  board:", line.strip())
            item = parse(line)
            if item is None:
                continue
            if "end" in item:
                note = f" | {item['dropped']} not counted, table full" if item["dropped"] else ""
                print(f"{datetime.now():%H:%M:%S}  {summary(window, near)}{note}", flush=True)
                window = []
            else:
                window.append(item)
    except KeyboardInterrupt:
        pass
    finally:
        s.close()


if __name__ == "__main__":
    main()
