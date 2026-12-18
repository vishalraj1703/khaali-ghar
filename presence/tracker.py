"""Decides who is home, and which connected devices are unknown. No network code here, so it is easy to test.

A family phone is "home" while it was seen on the home WiFi in the last 15 minutes. A locked phone can
vanish from the router's list for a while, so one missed check must not mean the person left.
"""
from datetime import timedelta

LEAVE_AFTER = timedelta(minutes=15)

# Words in a device name that suggest a phone.
PHONE_WORDS = ("iphone", "android", "galaxy", "samsung", "redmi", "xiaomi", "poco", "oneplus", "vivo",
               "iqoo", "oppo", "realme", "pixel", "moto", "nokia", "nothing", "phone")


def norm(mac):
    """'AA-BB-CC-DD-EE-FF' and 'aa:bb:cc:dd:ee:ff' are the same address."""
    return mac.strip().lower().replace("-", ":")


def is_private(mac):
    """Phones make up their own "private" addresses, which have bit 2 of the first byte set."""
    return int(norm(mac)[1], 16) & 2 == 2


def likely_phone(device):
    return is_private(device["mac"]) or any(w in device["name"].lower() for w in PHONE_WORDS)


class Tracker:
    def __init__(self, family, household):
        """family: {"Asha": ["aa:bb:..", ..], ..}, one or more addresses per person.
        household: {"aa:bb:..": "TV", ..}, the home's own devices, which are never unknown."""
        self.family = {name: {norm(m) for m in macs} for name, macs in family.items()}
        self.household = {norm(m) for m in household}
        self.last_seen = {name: None for name in family}

    def label(self, mac):
        """The family member's name, "household", or None for an unknown device."""
        mac = norm(mac)
        for name, macs in self.family.items():
            if mac in macs:
                return name
        return "household" if mac in self.household else None

    def update(self, devices, now):
        """devices: what is connected now, each {"mac", "name", ...}. now: a time with time zone.
        Returns the summary in the shared format, and the list of unknown devices."""
        seen = {norm(d["mac"]) for d in devices}
        for name, macs in self.family.items():
            if seen & macs:
                self.last_seen[name] = now
        people = []
        for name, t in self.last_seen.items():
            people.append({
                "name": name,
                "home": t is not None and now - t < LEAVE_AFTER,
                "lastSeen": t.isoformat(timespec="seconds") if t else None,
            })
        unknown = [d for d in devices if self.label(d["mac"]) is None]
        summary = {"anyFamilyHome": any(p["home"] for p in people), "people": people, "unknownDevices": len(unknown)}
        return summary, unknown
