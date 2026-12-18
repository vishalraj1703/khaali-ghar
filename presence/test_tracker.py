"""Tests for tracker.py with made-up phones and a fake clock. Run: python presence/test_tracker.py"""
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from airtel_router import connected
from tracker import Tracker, is_private, likely_phone

IST = timezone(timedelta(hours=5, minutes=30))
START = datetime(2026, 12, 18, 21, 0, tzinfo=IST)
ASHA = {"mac": "02:00:00:00:00:01", "name": "Asha-phone"}
RAVI = {"mac": "02:00:00:00:00:02", "name": "Ravi-phone"}
TV = {"mac": "00:11:22:33:44:55", "name": "TV"}


def tracker():
    return Tracker({"Asha": ["02-00-00-00-00-01"], "Ravi": ["02:00:00:00:00:02"]}, {"00:11:22:33:44:55": "TV"})


def at(minutes):
    return START + timedelta(minutes=minutes)


class TestTracker(unittest.TestCase):
    def test_locked_phone_missing_for_a_while_stays_home(self):
        t = tracker()
        t.update([ASHA], at(0))
        s, _ = t.update([], at(14))
        self.assertTrue(s["people"][0]["home"])

    def test_away_after_15_minutes_with_correct_last_seen(self):
        t = tracker()
        t.update([ASHA], at(0))
        t.update([ASHA], at(5))
        s, _ = t.update([], at(20))
        self.assertFalse(s["people"][0]["home"])
        self.assertEqual(s["people"][0]["lastSeen"], "2026-12-18T21:05:00+05:30")
        self.assertFalse(s["anyFamilyHome"])

    def test_back_home_at_once(self):
        t = tracker()
        t.update([ASHA], at(0))
        t.update([], at(30))
        s, _ = t.update([ASHA], at(31))
        self.assertTrue(s["people"][0]["home"])

    def test_one_of_two_leaves_family_still_home(self):
        t = tracker()
        t.update([ASHA, RAVI], at(0))
        s, _ = t.update([RAVI], at(20))
        self.assertEqual([p["home"] for p in s["people"]], [False, True])
        self.assertTrue(s["anyFamilyHome"])

    def test_never_seen_is_away(self):
        s, _ = tracker().update([], at(0))
        self.assertEqual(s["people"][0], {"name": "Asha", "home": False, "lastSeen": None})

    def test_unknown_devices_leave_out_family_and_household(self):
        guest = {"mac": "DA:00:00:00:00:09", "name": "iPhone"}
        s, unknown = tracker().update([ASHA, TV, guest], at(0))
        self.assertEqual(s["unknownDevices"], 1)
        self.assertEqual(unknown, [guest])

    def test_phone_hints(self):
        self.assertTrue(is_private("da:00:00:00:00:09"))
        self.assertFalse(is_private("00:11:22:33:44:55"))
        self.assertTrue(likely_phone({"mac": "00:11:22:33:44:55", "name": "Galaxy-S23"}))
        self.assertFalse(likely_phone(TV))


class TestRouterList(unittest.TestCase):
    def test_only_attached_devices_count(self):
        hosts = [
            {"MAC": "02:00:00:00:00:01", "hostName": "a", "ip": "192.168.1.5", "attachedTo": "/api/landev/wifiradios/2/ssids/1"},
            {"MAC": "00:11:22:33:44:55", "hostName": "b", "ip": "192.168.1.6", "attachedTo": "/api/landev/ethernets/1"},
            {"MAC": "02:00:00:00:00:03", "hostName": "c", "ip": "", "attachedTo": ""},
        ]
        self.assertEqual([d["link"] for d in connected(hosts)], ["wifi", "cable"])


if __name__ == "__main__":
    unittest.main()
