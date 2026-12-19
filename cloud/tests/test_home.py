"""Tests of the AWS programs without AWS: a pretend table (moto), and pretend Telegram, IoT and Step Functions.
Run: python -m unittest discover cloud/tests   (needs: pip install boto3 "moto[dynamodb,s3,ssm]")"""
import json, os, sys, unittest
from unittest import mock

os.environ.update(AWS_DEFAULT_REGION="ap-south-1", AWS_ACCESS_KEY_ID="test", AWS_SECRET_ACCESS_KEY="test",
                  TABLE="t", TELEGRAM="/tg", FLOW="arn:flow", DEVICE="home-1", EVIDENCE="evidence")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
import boto3
from moto import mock_aws
import home

TG = {"token": "T", "secret": "S", "family": [11, 12], "neighbour": 99, "home": "Asha"}


class Base(unittest.TestCase):
    def setUp(self):
        self.aws = mock_aws(); self.aws.start(); self.addCleanup(self.aws.stop)
        home._table = None; home._tg = dict(TG)
        boto3.resource("dynamodb").create_table(
            TableName="t", BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[{"AttributeName": k, "AttributeType": "S"} for k in ("pk", "sk")],
            KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}, {"AttributeName": "sk", "KeyType": "RANGE"}])
        boto3.client("s3").create_bucket(Bucket="evidence", ObjectLockEnabledForBucket=True, CreateBucketConfiguration={"LocationConstraint": "ap-south-1"})
        self.sent, self.cmds, self.flows, self.resumed = [], [], [], []
        def patch(name, fn): p = mock.patch.object(home, name, fn); p.start(); self.addCleanup(p.stop)
        patch("tg_call", lambda method, **b: self.sent.append((method, b)) or {"ok": 1})
        self.spoken = []; self.speak = home.speak; patch("speak", lambda what, chats: self.spoken.append((what, list(chats))))
        patch("command", lambda name, **m: self.cmds.append((name, m)))
        patch("finish_wait", lambda a, ans, by: self.resumed.append((a.get("token"), ans)) or True)
        p = mock.patch.object(home.time, "sleep"); p.start(); self.addCleanup(p.stop)
        real = boto3.client
        sfn = mock.Mock(); sfn.exceptions.ExecutionAlreadyExists = KeyError
        sfn.start_execution = lambda **k: self.flows.append(k)
        p = mock.patch.object(home.boto3, "client", lambda n, **k: sfn if n == "stepfunctions" else real(n, **k)); p.start(); self.addCleanup(p.stop)

    def live(self, age=0, **more):
        home.table().put_item(Item={"pk": "home-1", "sk": "LIVE", "at": home.now_ms() - age * 1000, "state": "movement", "mode": "away", "alert": "none", **more})

    def ask(self, why="door", wait=120):
        home.on_event({"kind": "alert_sent", "id": "b1-5", "alertId": "b1-5", "why": why, "wait": wait, "text": "Someone came in. Is it one of you?"})
        self.alert = json.loads(self.flows[-1]["input"])["alert"]
        home.step({"do": "ask", "token": "TOK", "alert": self.alert})

    def status(self): return home.get("ALERT")["status"]
    def texts(self, chat): return [b["text"] for m, b in self.sent if m == "sendMessage" and b["chat_id"] == chat]
    def kinds(self): return [x["kind"] for x in json.loads(home.api({"routeKey": "GET /events"})["body"])]
    def press(self, chat, data, secret="S"):
        return home.api({"routeKey": "POST /telegram", "headers": {"x-telegram-bot-api-secret-token": secret},
                         "body": json.dumps({"callback_query": {"id": "q", "data": data, "from": {"first_name": "Riya"}, "message": {"message_id": 1, "chat": {"id": chat}}}})})


class TestQuestion(Base):
    def test_question_reaches_family_with_buttons_but_not_neighbour(self):
        self.ask()
        self.assertEqual(len(self.texts(11)), 1); self.assertEqual(len(self.texts(12)), 1); self.assertEqual(self.texts(99), [])
        self.assertLess(len("a:b1-5:yes"), 64)

    def test_same_message_twice_asks_once(self):
        self.ask(); home.on_event({"kind": "alert_sent", "id": "b1-5", "alertId": "b1-5"})
        self.assertEqual(len(self.flows), 1)

    def test_yes_in_telegram(self):
        self.ask(); self.press(11, "a:b1-5:yes")
        self.assertEqual(self.cmds, [("yes", {})]); self.assertEqual(self.resumed, [("TOK", "yes")])
        home.step({"do": "family", "alert": self.alert, "by": "Riya"}); self.assertEqual(self.status(), "family")

    def test_only_first_answer_counts(self):
        self.ask(); self.press(11, "a:b1-5:yes"); self.press(12, "a:b1-5:no")
        self.assertEqual(self.cmds, [("yes", {})]); self.assertEqual(self.sent[-1][1]["text"], "This alert is already closed.")

    def test_strangers_and_wrong_secret_are_ignored(self):
        self.ask(); self.press(555, "a:b1-5:yes"); self.press(99, "a:b1-5:yes")
        self.assertEqual(self.press(11, "a:b1-5:yes", secret="wrong")["statusCode"], 403); self.assertEqual(self.cmds, [])

    def test_no_in_app_tells_neighbour(self):
        self.ask(); self.live(alert="alarm")
        r = home.api({"routeKey": "POST /answer", "body": json.dumps({"id": "b1-5", "answer": "no"})})
        self.assertEqual(r["statusCode"], 200); self.assertEqual(self.cmds, [("no", {})])
        home.step({"do": "alarm", "alert": self.alert}); home.step({"do": "neighbour", "alert": self.alert})
        self.assertIn("Don't go in", self.texts(99)[0]); self.assertIn("neighbour_told", self.kinds()); self.assertEqual(self.status(), "alarm")
        self.press(11, "a:b1-5:yes")             # it was family after all
        self.assertEqual(self.cmds[-1], ("yes", {})); self.assertEqual(self.status(), "family"); self.assertIn("False alarm", self.texts(99)[-1])

    def test_no_reply(self):
        self.ask(); self.live(alert="alarm"); self.assertEqual(home.step({"do": "check", "alert": self.alert}), {"result": "alarm"})
        self.live(alert="none"); self.assertEqual(home.step({"do": "check", "alert": self.alert}), {"result": "calm"})
        home.step({"do": "calm", "alert": self.alert}); self.assertEqual(self.status(), "cancelled"); self.assertEqual(self.texts(99), [])

    def test_board_vanishes_during_question_is_suspicious(self):
        self.ask(); self.live(age=60); self.assertEqual(home.step({"do": "check", "alert": self.alert}), {"result": "offline"})
        home.step({"do": "neighbour", "alert": self.alert}); self.assertIn("suddenly went offline", self.texts(99)[0])

    def test_family_phone_closes_question(self):
        self.ask(); home.on_event({"kind": "family_home", "id": "b1-6", "text": "A family phone is home"})
        self.assertEqual(self.status(), "family"); self.assertEqual(self.resumed, [("TOK", "stopped")])

    def test_neighbour_not_set_up_is_said_honestly(self):
        home._tg["neighbour"] = None; self.ask(); self.live(alert="alarm"); home.step({"do": "neighbour", "alert": self.alert})
        self.assertIn("could NOT reach", self.texts(11)[-1]); self.assertNotIn("neighbour_told", self.kinds())

    def test_voice_after_the_text(self):
        self.ask(); self.assertEqual(self.spoken, [("door", [11, 12])])
        self.live(alert="alarm"); home.step({"do": "neighbour", "alert": self.alert}); self.assertEqual(self.spoken[1:], [("neighbour", [99]), ("alarm", [11, 12])])

    def test_broken_voice_never_stops_the_alert(self):
        with mock.patch.object(home, "speak", self.speak), mock.patch.object(home.boto3, "client", side_effect=OSError):
            home.speak("door", [11])

    def test_works_without_telegram(self):
        with mock.patch.object(home, "telegram", lambda: None):
            self.ask(); self.live(alert="alarm"); home.step({"do": "neighbour", "alert": self.alert}); self.assertEqual(self.status(), "alarm")


class TestRecord(Base):
    """The Police Report and the record that cannot be changed secretly."""
    def setUp(self):
        super().setUp()
        home.on_event({"kind": "movement", "id": "b1-4", "text": "Movement at home"})
        self.ask(); home.on_event({"kind": "alarm", "id": "b1-6", "alertId": "b1-5", "text": "Alarm on"})

    def report(self, aid="b1-5"):
        r = home.api({"routeKey": "GET /report/{id}", "pathParameters": {"id": aid}}); return r["statusCode"], json.loads(r["body"])

    def edit(self, sk, **new):
        item = home.get(sk); item.update(new); home.table().put_item(Item=item)

    def test_untouched(self):
        code, r = self.report()
        self.assertEqual(code, 200); self.assertEqual([e["kind"] for e in r["events"]], ["movement", "alert_sent", "alarm"])
        self.assertEqual((r["record"]["ok"], r["record"]["locked"], r["record"]["total"], r["why"]), (True, 3, 3, "door")); self.assertEqual(len(r["fingerprint"]), 64)

    def test_changed_event_is_noticed(self):
        self.edit("EVT#b1-5", text="Nothing happened"); r = self.report()[1]["record"]; self.assertFalse(r["ok"]); self.assertIn("changed", r["problem"])

    def test_changed_event_with_new_fingerprint_is_noticed(self):
        e = home.get("EVT#b1-6"); e["text"] = "Nothing"; e["hash"] = home.fingerprint(e); home.table().put_item(Item=e); self.edit("CHAIN", hash=e["hash"])
        r = self.report()[1]["record"]; self.assertFalse(r["ok"]); self.assertIn("locked copy", r["problem"])     # even the whole chain was rebuilt

    def test_removed_event_is_noticed(self):
        for sk in ("EVT#b1-4", "EVT#b1-6"):
            with self.subTest(sk):
                item = home.get(sk); home.table().delete_item(Key={"pk": "home-1", "sk": sk}); ok = self.report()[1]["record"]["ok"]
                home.table().put_item(Item=item); self.assertEqual(ok, sk == "EVT#b1-4")      # the oldest ones expire after 30 days

    def test_middle_event_removed(self):
        home.on_event({"kind": "movement_end", "id": "b1-7", "text": "Movement stopped"}); home.table().delete_item(Key={"pk": "home-1", "sk": "EVT#b1-6"})
        self.assertIn("missing", self.report()[1]["record"]["problem"])

    def test_second_copy_cannot_hide_a_change(self):
        e = home.get("EVT#b1-6"); e["text"] = "Nothing"; e["hash"] = home.fingerprint(e); home.table().put_item(Item=e); self.edit("CHAIN", hash=e["hash"])
        home.lock_copy(json.loads(json.dumps({k: v for k, v in e.items() if k not in ("pk", "sk", "ttl")}, default=int))); self.assertFalse(self.report()[1]["record"]["ok"])

    def test_locked_storage_down_never_stops_an_alert(self):
        with mock.patch.dict(os.environ, EVIDENCE="missing"):
            home.on_event({"kind": "movement_end", "id": "b1-8", "text": "Movement stopped"})
        r = self.report()[1]["record"]; self.assertTrue(r["ok"]); self.assertEqual((r["locked"], r["total"]), (3, 4))

    def test_replay_has_only_the_seconds_of_the_incident(self):
        asked = int(home.datetime.fromisoformat(home.get("EVT#b1-5")["ts"]).timestamp())
        for s in (-60, -15, -1, 0, 30, 599, 601, 900):
            home.table().put_item(Item={"pk": "home-1#SEC", "sk": home.iso((asked + s) * 1000), "ts": home.iso((asked + s) * 1000), "state": "movement", "level": s, "ttl": 1})
        r = self.report()[1]; self.assertEqual([x["level"] for x in r["replay"]], [-15, -1, 0, 30, 599]); self.assertNotIn("ttl", r["replay"][0])
        self.assertTrue(r["record"]["ok"])
        self.assertEqual([x["level"] for x in json.loads(json.dumps(home.replay(home.iso(asked * 1000), home.iso((asked + 40) * 1000)), default=float))], [-15, -1, 0, 30])

    def test_unknown_alert(self): self.assertEqual(self.report("zzz")[0], 404)


class TestRest(Base):
    def test_new_device_only_informs(self):
        home.on_event({"kind": "new_device", "id": "b1-9", "text": "A device we don't know joined the home WiFi"})
        self.assertIn("No alarm", self.texts(11)[0]); self.assertEqual(self.texts(99), []); self.assertEqual(self.flows, [])

    def test_phone_near_is_only_a_clue(self):
        home.on_event({"kind": "phone_near", "id": "b1-9", "text": "A phone in use was heard close to the board"})
        self.assertEqual(json.loads(home.api({"routeKey": "GET /events"})["body"])[0]["kind"], "phone_near")
        self.assertEqual(self.texts(11), []); self.assertEqual(self.flows, [])

    def test_messages_from_an_internet_outage(self):
        then = home.iso(home.now_ms() - 600000)
        home.on_event({"kind": "alert_sent", "id": "b1-8", "alertId": "b1-8", "ts": then}); self.assertEqual(self.flows, [])
        home.on_event({"kind": "alarm", "id": "b1-9", "ts": then}); self.assertIn("While the internet", self.texts(11)[0])
        self.assertEqual(json.loads(home.api({"routeKey": "GET /events"})["body"])[0]["ts"], then)

    def test_offline_only_if_really_gone(self):
        self.live(); home.on_event({"kind": "offline"}); self.assertEqual(self.sent, [])
        self.live(age=40); home.on_event({"kind": "offline"}); self.assertIn("offline", self.texts(11)[0])

    def test_state_for_the_app(self):
        self.live(level=home.Decimal("3.25"), links={"A": {"ok": True, "level": home.Decimal("1.5")}}); self.ask()
        s = json.loads(home.api({"routeKey": "GET /state"})["body"])
        self.assertTrue(s["live"]["online"]); self.assertEqual(s["live"]["level"], 3.25); self.assertEqual(s["alert"]["status"], "waiting"); self.assertNotIn("token", s["alert"])
        self.live(age=30); self.assertFalse(json.loads(home.api({"routeKey": "GET /state"})["body"])["live"]["online"])

    def test_empty_home(self):
        s = json.loads(home.api({"routeKey": "GET /state"})["body"]); self.assertIsNone(s["live"]); self.assertIsNone(s["alert"])

    def test_commands(self):
        send = lambda b: home.api({"routeKey": "POST /command", "body": json.dumps(b)})["statusCode"]
        self.assertEqual([send({"mode": "away"}), send({"pause": 60}), send({"simulate": True})], [200] * 3)
        self.assertEqual([send({"mode": "hack"}), send({"pause": 99999}), send({}), send([1])], [400] * 4)
        self.assertEqual(self.cmds, [("mode", {"mode": "away"}), ("pause", {"minutes": 60}), ("simulate", {})])

    def test_room_layout(self):
        call = lambda b: home.api({"routeKey": "POST /layout", "body": json.dumps(b)})["statusCode"]
        read = lambda: json.loads(home.api({"routeKey": "GET /layout"})["body"])
        thing = lambda k, **m: {"kind": k, "x": 0.5, "z": -1.2, "turn": 1, **m}
        room = {"w": 3.5, "d": 2.75, "wall": "blue", "items": [thing(k) for k in ("door", "A", "B", "R", "sofa")]}
        self.assertIsNone(read()); self.assertEqual(call({**room, "extra": "x"}), 200); self.assertEqual(read(), room)
        bad = [{}, {**room, "w": 99}, {**room, "wall": "<b>"}, {**room, "w": float("nan")}, {**room, "items": room["items"][1:]}, {**room, "items": 5},
               {**room, "items": room["items"] * 2}, {**room, "items": room["items"] + [thing("person")]}, {**room, "items": room["items"] + [thing("bed")] * 30},
               {**room, "items": room["items"] + [thing("bed", x="1")]}]
        self.assertEqual([call(b) for b in bad], [400] * len(bad)); self.assertEqual(read(), room)

    def test_learn_the_empty_room(self):
        self.assertEqual(home.api({"routeKey": "POST /command", "body": '{"learn": true}'})["statusCode"], 200); self.assertEqual(self.cmds, [("learn", {})])

    def test_guard_off_closes_question(self):
        self.ask(); home.do_command({"mode": "home"}); self.assertEqual(self.status(), "cancelled"); self.assertEqual(self.resumed, [("TOK", "stopped")])

    def test_telegram_words(self):
        self.live(); self.assertIn("Movement at home", home.telegram_command(["/status"])); self.assertIn("30 minutes", home.telegram_command(["/expecting", "30"])); self.assertIn("Commands", home.telegram_command([]))

    def test_unknown_event_is_ignored(self):
        home.on_event({"kind": "evil"}); self.assertEqual(self.kinds(), [])


if __name__ == "__main__":
    unittest.main()
