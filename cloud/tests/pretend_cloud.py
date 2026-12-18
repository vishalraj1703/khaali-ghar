"""Our real AWS programs on this computer, with a pretend board, login and Step Functions. To try the app without AWS.

python cloud/tests/pretend_cloud.py        (needs: pip install boto3 "moto[dynamodb,s3,ssm]")
Put this in app/src/data/aws-config.json, then `npm run dev`:
  {"api": "http://127.0.0.1:8790", "region": "x", "clientId": "x", "login": "http://127.0.0.1:8790/login"}
Any email; the first password is "first", then you choose your own. The question here waits 25 seconds.
"""
import json, queue, threading, time
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import test_home as T
from test_home import home

WAIT = 25
t = T.Base(); t.setUp()
real_sleep = threading.Event().wait                     # the tests replace time.sleep
board = {"mode": "away", "setMode": "auto", "alert": "none", "until": 0, "deadline": 0}
answers = {}
home.command = lambda name, **m: on_command(name, m)
home.finish_wait = lambda a, ans, by: answers[a["token"]].put({"answer": ans, "by": by}) or True if a.get("token") in answers else False
home.tg_call = lambda method, **b: print("Telegram to", b.get("chat_id"), "|", b.get("text")) or {"ok": 1}


def event(kind, text, **more):
    home.on_event({"kind": kind, "text": text, "ts": home.iso(), **more})


def on_command(name, m):
    now = time.time()
    if name == "mode":
        board.update(setMode=m["mode"], mode="away" if m["mode"] == "auto" else m["mode"], alert="none")
        event("armed" if board["mode"] != "home" else "disarmed", f"Guard: {board['mode']}")
    elif name == "simulate":
        board["until"] = now + 8
        event("simulated", "Test movement started by the family"); event("movement", "Movement at home")
        if board["mode"] != "home":
            board.update(alert="asking", deadline=now + WAIT)
            aid = f"b{int(now)}"
            event("alert_sent", "Someone came in and no family phone is here. Is it one of you?", id=aid, alertId=aid, wait=WAIT, why="door", family="none")
            threading.Thread(target=flow, args=(json.loads(t.flows[-1]["input"])["alert"],), daemon=True).start()
    elif name == "learn":
        board["learn"] = now + 10                        # the real board waits a minute first
    elif name == "ours":
        board["unknown"] = 0
    elif name == "yes":
        board["alert"] = "none"; event("answered_yes", "Family said it is one of them")
    elif name == "no":
        board["alert"] = "alarm"; event("answered_no", "Family said it is not them"); event("alarm", "Alarm on: movement at home")


def flow(alert):
    """The same path as alert-flow.asl.json."""
    token = alert["id"]; answers[token] = queue.Queue()
    run = lambda do, **m: home.step({"do": do, "alert": alert, **m})
    run("ask", token=token)
    try:
        r = answers[token].get(timeout=WAIT)
    except queue.Empty:
        real_sleep(5)
        return run("neighbour") if run("check")["result"] != "calm" else run("calm")
    if r["answer"] == "yes":
        return run("family", by=r["by"])
    if r["answer"] == "no":
        run("alarm"); run("neighbour")


def heart():
    n = 0
    while not real_sleep(1):
        now, n = time.time(), n + 1
        moving = now < board["until"]
        if board["alert"] == "asking" and now > board["deadline"]:
            board["alert"] = "alarm"; event("no_answer", "Nobody answered"); event("alarm", "Alarm on: movement at home")
        level = Decimal(str(round((6 + n % 5) if moving else 0.8 + n % 4 / 10, 2)))
        if board["until"] and now > board["until"] + 5:
            board["until"] = 0; event("movement_end", "Movement stopped. It lasted 8 seconds")
        home.table().put_item(Item={"pk": "home-1", "sk": "FAMILY", "people": [{"name": "Asha", "home": False, "lastSeen": home.iso(home.now_ms() - 7200000)}], "devices": 6, "unknown": board.get("unknown", -1)})
        home.table().put_item(Item={"pk": "home-1", "sk": "LIVE", "at": home.now_ms(), "deviceId": "home-1", "ts": home.iso(), "armed": board["mode"] != "home",
            "mode": board["mode"], "setMode": board["setMode"], "state": "movement" if moving else "quiet", "level": level, "learning": now < board.get("learn", 0),
            "links": {"A": {"ok": True, "level": level}, "R": {"ok": True, "level": level}}, "doorway": "crossed" if moving else "clear", "alert": board["alert"], "familyHome": False})


class Web(BaseHTTPRequestHandler):
    def out(self, code, body):
        self.send_response(code)
        for k, v in (("Access-Control-Allow-Origin", "*"), ("Access-Control-Allow-Headers", "*, authorization"), ("Content-Type", "application/json")):
            self.send_header(k, v)
        self.end_headers(); self.wfile.write(body.encode())

    def do_OPTIONS(self): self.out(204, "")
    def do_GET(self): self.do_POST()
    def log_message(self, *a): pass

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()
        if self.path == "/login":
            b = json.loads(body); p = b.get("AuthParameters", {})
            if p.get("PASSWORD") == "first":
                return self.out(200, json.dumps({"ChallengeName": "NEW_PASSWORD_REQUIRED", "Session": "s"}))
            if p.get("PASSWORD") == "wrong":
                return self.out(400, json.dumps({"__type": "NotAuthorizedException"}))
            return self.out(200, json.dumps({"AuthenticationResult": {"IdToken": "id", "RefreshToken": "r", "ExpiresIn": 3600}}))
        if self.headers.get("Authorization") != "Bearer id":
            return self.out(401, "{}")
        route, params = self.path, {}
        if route.startswith("/report/"): route, params = "/report/{id}", {"id": route[8:]}
        r = home.api({"routeKey": f"{self.command} {route}", "body": body, "pathParameters": params})
        self.out(r["statusCode"], r["body"])


threading.Thread(target=heart, daemon=True).start()
print("ready on http://127.0.0.1:8790", flush=True)
ThreadingHTTPServer(("127.0.0.1", 8790), Web).serve_forever()
