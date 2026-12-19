"""Tests for nearby.py with made-up lines like Board B prints. Run: python presence/test_nearby.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nearby import parse, phone_like, summary

LINES = [
    "N,W,-50,3,da:00:00:00:00:01,1,1a2b3c4d",   # near WiFi search
    "N,W,-52,1,de:00:00:00:00:02,1,1a2b3c4d",   # same capabilities, new random address
    "N,W,-80,2,ee:00:00:00:00:03,1,99999999",   # far
    "N,B,-55,4,5a:00:00:00:00:04,1,0000004c",   # near Apple phone-like
    "N,B,-58,2,c0:00:00:00:00:05,2,0000ffff",   # near static address, no maker: not phone-like
    "N,B,-85,1,4b:00:00:00:00:06,1,00000075",   # far Samsung
]


class TestNearby(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(parse("N,end,6,0"), {"end": True, "dropped": 0})
        self.assertEqual(parse(LINES[3])["extra"], 0x4C)
        self.assertIsNone(parse('J,{"state":"quiet"}'))
        self.assertIsNone(parse("N,W,bad,line"))

    def test_phone_like(self):
        items = [parse(l) for l in LINES]
        self.assertEqual([phone_like(s) for s in items], [True, True, True, True, False, True])

    def test_summary(self):
        text = summary([parse(l) for l in LINES], near=-65)
        self.assertIn("WiFi search: 2 near (1 kinds), 1 far", text)
        self.assertIn("Bluetooth phone-like: 1 near (Apple 1), 1 far", text)
        self.assertIn("strongest -50 dBm", text)


if __name__ == "__main__":
    unittest.main()
