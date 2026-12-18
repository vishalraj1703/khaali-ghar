"""Who is home, from the devices on the home WiFi.

usage:
  python presence/run.py devices        list what is on the WiFi now, to find each family phone
  python presence/run.py learn          save everything on the WiFi now, except family phones, as the home's own devices
  python presence/run.py watch [--json] check about every 45 seconds and print who is home
  python presence/run.py check          router only: show the router's field names, with addresses hidden

Two ways to find the devices, chosen by "source" in the settings:
  "arp"     (default) this Windows laptop asks every address on the WiFi. No password needed.
  "router"  read the list from our Airtel router. Needs the router's admin login under "router".

The settings, with the phone addresses, are in presence.json in a private folder outside this repo:
the folder named by the KG_PRIVATE environment variable, or else ~/khaali-ghar-private.
"""
import json
import os
import sys
import time
import urllib.error
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from airtel_router import AirtelRouter, RouterError, connected
from tracker import Tracker, likely_phone, norm

EVERY = 30  # seconds to wait between checks
PRIVATE = os.environ.get("KG_PRIVATE") or os.path.join(os.path.expanduser("~"), "khaali-ghar-private")
SETTINGS = os.path.join(PRIVATE, "presence.json")


def load():
    """Returns the settings, and a function that lists the devices on the WiFi now."""
    if not os.path.exists(SETTINGS):
        sys.exit(f"No settings found. Copy presence/presence.example.json to {SETTINGS} and fill it in.")
    with open(SETTINGS, encoding="utf-8") as f:
        s = json.load(f)
    r = s.get("router", {})
    address = r.get("address", "192.168.1.1")
    if s.get("source", "arp") == "router":
        router = AirtelRouter(address, r["user"], r["password"])
        return s, lambda: connected(router.hosts()), router
    import arp_scan
    return s, lambda: arp_scan.scan(address), None


def hide(mac):
    return "xx:xx:xx:xx:" + norm(mac)[-5:]


def by_ip(d):
    return [int(x) for x in d["ip"].split(".")] if d["ip"] else [999]


def devices(settings, read):
    t = Tracker(settings.get("family", {}), settings.get("household", {}))
    rows = read()
    print(f"{len(rows)} devices on the WiFi\n")
    print(f"{'Address':19} {'IP':16} {'Name':28} What")
    for d in sorted(rows, key=by_ip):
        who = t.label(d["mac"]) or ("unknown, likely a phone" if likely_phone(d) else "unknown")
        print(f"{norm(d['mac']):19} {d['ip']:16} {d['name'][:28]:28} {who}")


def learn(settings, read):
    t = Tracker(settings.get("family", {}), settings.get("household", {}))
    household = settings.setdefault("household", {})
    added = 0
    for d in read():
        if t.label(d["mac"]) is None:
            household[norm(d["mac"])] = d["name"] or "no name"
            print(f"  added {d['name'] or 'no name'} ({hide(d['mac'])})")
            added += 1
    with open(SETTINGS, "w", encoding="utf-8") as f:
        json.dump(settings, f, indent=2)
    print(f"{added} devices saved as the home's own. Check the list in {SETTINGS} and remove any guest's device.")


def watch(settings, read, as_json):
    t = Tracker(settings.get("family", {}), settings.get("household", {}))
    if not t.family:
        sys.exit(f"No family phones yet. Add them under \"family\" in {SETTINGS}.")
    was_home, reported = None, set()
    while True:
        try:
            rows = read()
        except (urllib.error.URLError, OSError, ValueError) as e:  # router busy or WiFi down: try again next time
            print(f"{datetime.now():%H:%M:%S}  could not read the devices: {e}", flush=True)
            time.sleep(EVERY)
            continue
        now = datetime.now().astimezone()
        summary, unknown = t.update(rows, now)
        people = "  ".join(
            f"{p['name']} {'home' if p['home'] else 'away'}"
            + ("" if not p["lastSeen"] else f" (last seen {p['lastSeen'][11:19]})")
            for p in summary["people"])
        print(f"{now:%H:%M:%S}  {people}  | unknown devices: {summary['unknownDevices']}", flush=True)
        if was_home is not None and summary["anyFamilyHome"] != was_home:
            print("  >> family_home: a family phone is back" if summary["anyFamilyHome"]
                  else "  >> family_left: every family phone has been away for 15 minutes", flush=True)
        was_home = summary["anyFamilyHome"]
        for d in unknown:
            if norm(d["mac"]) not in reported:
                reported.add(norm(d["mac"]))
                kind = "likely a phone" if likely_phone(d) else "not a phone, as far as we can tell"
                print(f"  >> unknown device joined: {d['name'] or 'no name'} ({hide(d['mac'])}), {kind}", flush=True)
        if as_json:
            print("P," + json.dumps(summary, separators=(",", ":")), flush=True)
        time.sleep(EVERY)


def check(router):
    hosts = router.hosts()
    print(f"The router lists {len(hosts)} devices. Fields: {sorted({k for h in hosts for k in h})}")
    for h in hosts[:3]:
        safe = {k: (hide(v) if k == "MAC" else "(hidden)" if k in ("ip", "ip6", "hostName", "duid") else v)
                for k, v in h.items()}
        print(json.dumps(safe))
    print(f"{len(connected(hosts))} of them count as connected.")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd not in ("devices", "learn", "watch", "check"):
        sys.exit(__doc__)
    settings, read, router = load()
    try:
        if cmd == "devices":
            devices(settings, read)
        elif cmd == "learn":
            learn(settings, read)
        elif cmd == "watch":
            watch(settings, read, "--json" in sys.argv)
        elif router:
            check(router)
        else:
            sys.exit('"check" is only for "source": "router".')
    except RouterError as e:
        sys.exit(str(e))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
