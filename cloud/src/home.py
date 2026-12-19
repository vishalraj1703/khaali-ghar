"""All the programs of Khaali Ghar's AWS part.

on_event  a message from Board B: save it, and start the question when it asks for one
step      one step of the question (Step Functions calls it, see alert-flow.asl.json)
api       the phone app, and Telegram's button presses
"""
import hashlib, hmac, json, os, random, time, urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key
from botocore.config import Config
from botocore.exceptions import ClientError

DEVICE = os.environ.get("DEVICE", "home-1")
IST = timezone(timedelta(hours=5, minutes=30))
KEEP_DAYS = 30
OFFLINE_AFTER = 15            # seconds without a status
KINDS = {"movement", "alert_sent", "answered_yes", "answered_no", "no_answer", "alarm", "neighbour_told", "armed",
         "disarmed", "family_left", "family_home", "offline", "online", "simulated", "movement_end", "new_device", "phone_near"}

_table = _tg = None


def table():
    global _table
    _table = _table or boto3.resource("dynamodb").Table(os.environ["TABLE"])
    return _table


def now_ms():
    return int(time.time() * 1000)


def iso(ms=None):
    return datetime.fromtimestamp((ms or now_ms()) / 1000, IST).isoformat(timespec="seconds")


def get(sk):
    return table().get_item(Key={"pk": DEVICE, "sk": sk}, ConsistentRead=True).get("Item")


def is_live(live):
    return bool(live) and now_ms() - int(live["at"]) < OFFLINE_AFTER * 1000


# ---- history: every event carries a fingerprint made from itself and the fingerprint of the event before it.
# Changing or removing one event breaks the chain. A copy of each event also goes into locked storage (S3 Object Lock).
FACTS = ("id", "at", "ts", "kind", "text", "alertId", "why", "family", "n", "prev")


def fingerprint(item):
    facts = {k: int(item[k]) if k in ("at", "n") else item[k] for k in FACTS if k in item}
    return hashlib.sha256(json.dumps(facts, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def save_event(kind, text, at=None, event_id=None, **more):
    """Returns False if this event was already saved (messages can arrive twice)."""
    at = int(at or now_ms())
    event_id = event_id or f"c{at}-{kind}"
    item = {"id": event_id, "at": at, "ts": iso(at), "kind": kind, "text": text, **{k: v for k, v in more.items() if v}}
    db = table().meta.client
    for attempt in range(10):                    # two events at the same moment: one waits for the other
        head = get("CHAIN") or {"n": 0, "hash": "start"}
        item.update(n=int(head["n"]) + 1, prev=head["hash"])
        item["hash"] = fingerprint(item)
        try:
            db.transact_write_items(TransactItems=[
                {"Put": {"TableName": table().name, "ConditionExpression": "attribute_not_exists(sk)",
                         "Item": {"pk": DEVICE, "sk": f"EVT#{event_id}", "ttl": at // 1000 + KEEP_DAYS * 86400, **item}}},
                {"Put": {"TableName": table().name, "ConditionExpression": "attribute_not_exists(sk) OR #h = :prev",
                         "ExpressionAttributeNames": {"#h": "hash"}, "ExpressionAttributeValues": {":prev": head["hash"]},
                         "Item": {"pk": DEVICE, "sk": "CHAIN", "n": item["n"], "hash": item["hash"]}}}])
            break
        except ClientError as e:
            if e.response["Error"]["Code"] not in ("TransactionCanceledException", "TransactionConflictException"):
                raise
            if (e.response.get("CancellationReasons") or [{}])[0].get("Code") == "ConditionalCheckFailed":
                return False
            time.sleep(random.uniform(0.02, 0.15))
    else:
        raise RuntimeError("could not save the event")
    lock_copy(item)
    return True


def evidence_key(item):
    return f"{DEVICE}/{int(item['n']):08d}-{item['id']}.json"


def lock_copy(item):
    """The alert must go on even if this fails; the report then shows that the copy is missing."""
    try:
        boto3.client("s3").put_object(Bucket=os.environ["EVIDENCE"], Key=evidence_key(item), ContentType="application/json",
                                      ChecksumAlgorithm="SHA256", Body=json.dumps(item, sort_keys=True).encode())
    except Exception as e:
        print("locked copy failed:", type(e).__name__)


def locked_fingerprint(item):
    """The fingerprint of the first locked copy. Later copies with the same name cannot replace it. None if there is none."""
    s3, key = boto3.client("s3"), evidence_key(item)
    old = [v for v in s3.list_object_versions(Bucket=os.environ["EVIDENCE"], Prefix=key).get("Versions", []) if v["Key"] == key]
    if not old:
        return None
    first = old[-1]                              # S3 lists the newest version first
    return fingerprint(json.loads(s3.get_object(Bucket=os.environ["EVIDENCE"], Key=key, VersionId=first["VersionId"])["Body"].read()))


def all_events():
    rows, more = [], {}
    while True:
        r = table().query(KeyConditionExpression=Key("pk").eq(DEVICE) & Key("sk").begins_with("EVT#"), ConsistentRead=True, **more)
        rows += r["Items"]
        if "LastEvaluatedKey" not in r:
            return rows
        more = {"ExclusiveStartKey": r["LastEvaluatedKey"]}


def check_chain(rows):
    """None if nothing was changed or removed, else what is wrong. The oldest events are deleted after 30 days, so it
    starts at the oldest one that is left."""
    rows = sorted(rows, key=lambda r: int(r["n"]))
    for i, r in enumerate(rows):
        if fingerprint(r) != r["hash"]:
            return f"An event was changed: {r['ts']}"
        if i and (int(r["n"]) != int(rows[i - 1]["n"]) + 1 or r["prev"] != rows[i - 1]["hash"]):
            return f"An event is missing before {r['ts']}"
    head = get("CHAIN")
    if rows and (not head or head["hash"] != rows[-1]["hash"]):
        return f"An event is missing after {rows[-1]['ts']}"
    return None


def report(alert_id):
    """Everything about one alert, for the police: from a minute before the question until half an hour after it."""
    rows = all_events()
    ask = next((r for r in rows if r["kind"] == "alert_sent" and r["id"] == alert_id), None)
    if not ask:
        return None
    t = int(ask["at"])
    end = min([t + 30 * 60000] + [int(r["at"]) for r in rows if r["kind"] == "alert_sent" and int(r["at"]) > t])
    mine = sorted((r for r in rows if t - 60000 <= int(r["at"]) < end), key=lambda r: (int(r["at"]), int(r["n"])))
    wrong, locked = check_chain(rows), 0
    for r in mine:
        copy = locked_fingerprint(r)
        locked += copy is not None
        if copy is not None and copy != r["hash"]:
            wrong = wrong or f"An event is different from its locked copy: {r['ts']}"
    return {"id": alert_id, "why": ask.get("why", "movement"), "family": ask.get("family", "not known"), "fingerprint": mine[-1]["hash"],
            "events": [pick(r, "id", "ts", "kind", "text", "alertId") for r in mine],
            "replay": replay(ask["ts"], next((r["ts"] for r in mine if r["kind"] == "movement_end" and int(r["at"]) > t), None)),
            "record": {"ok": wrong is None, "problem": wrong, "locked": locked, "total": len(mine), "checkedAt": iso()}}


def replay(asked, end=None):
    """The signals second by second, to play the incident again: from 15 seconds before the question until the movement
    ended, at most 10 minutes. Both times come from the board's clock. Not part of the locked record."""
    t = datetime.fromisoformat(asked)
    last = min(datetime.fromisoformat(end) if end else t + timedelta(minutes=10), t + timedelta(minutes=10))
    keys = Key("pk").eq(DEVICE + "#SEC") & Key("sk").between(*(x.astimezone(IST).isoformat(timespec="seconds") for x in (t - timedelta(seconds=15), last)))
    rows = table().query(KeyConditionExpression=keys, Limit=700)["Items"]
    return [pick(r, "ts", "state", "like", "phone", "level", "links", "doorway", "alert") for r in rows]


# ---- the open question. One item, so two phones can never give two answers ----
def set_alert(alert_id, status, only_if=None, **more):
    """Change the alert's status. Returns False if it was not in the state `only_if`."""
    names = {"#s": "status", "#i": "id", **{f"#{k}": k for k in more}}
    values = {":s": status, ":i": alert_id, **{f":{k}": v for k, v in more.items()}}
    cond = "#i = :i"
    if only_if:
        cond += " AND #s = :old"
        values[":old"] = only_if
    try:
        table().update_item(Key={"pk": DEVICE, "sk": "ALERT"}, ConditionExpression=cond,
                            UpdateExpression="SET #s = :s" + "".join(f", #{k} = :{k}" for k in more),
                            ExpressionAttributeNames=names, ExpressionAttributeValues=values)
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise


def finish_wait(alert, answer, by):
    """Let the waiting Step Function go on. It may have timed out just now, then Board B has already decided."""
    if not alert.get("token"):
        return False
    try:
        boto3.client("stepfunctions").send_task_success(taskToken=alert["token"], output=json.dumps({"answer": answer, "by": by}))
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] in ("TaskTimedOut", "TaskDoesNotExist", "InvalidToken"):
            return False
        raise


def answer(alert_id, yes, by):
    """YES or NO from the app or Telegram. Only the first answer counts."""
    alert = get("ALERT")
    if not alert or alert["id"] != alert_id:
        return False
    if alert["status"] == "waiting" and alert.get("token"):
        if not set_alert(alert_id, "answered", only_if="waiting", by=by):
            return False
        command("yes" if yes else "no")            # Board B first, so the buzzer reacts at once
        finish_wait(alert, "yes" if yes else "no", by)
        return True
    if alert["status"] == "alarm" and yes:          # "it was us" after the alarm started: stop the buzzer
        if not set_alert(alert_id, "family", only_if="alarm", by=by):
            return False
        command("yes")
        tell_family(f"{by} said it is one of you. The alarm is off. We won't ask again for 30 minutes. To guard again now, send /off and then /on.")
        tell_neighbour("False alarm, sorry. The family said it is one of them. You don't need to do anything.")
        return True
    return False


def command(name, **more):
    boto3.client("iot-data").publish(topic=f"kg/{DEVICE}/cmd", qos=1, payload=json.dumps({"cmd": name, **more}))


# ---- Telegram ----
def telegram():
    """{"token", "secret", "family": [chat ids], "neighbour": chat id or null, "home": "Family name"}, or None if not set up."""
    global _tg
    if _tg is None:
        try:
            p = boto3.client("ssm").get_parameter(Name=os.environ["TELEGRAM"], WithDecryption=True)
            _tg = json.loads(p["Parameter"]["Value"])
        except ClientError as e:
            if e.response["Error"]["Code"] != "ParameterNotFound":
                raise
            return None
    return _tg


def tg_call(method, **body):
    """A Telegram problem must never stop the alert. The token is part of the address, so errors are logged without it."""
    t = telegram()
    if not t:
        return None
    try:
        req = urllib.request.Request(f"https://api.telegram.org/bot{t['token']}/{method}", json.dumps(body).encode(),
                                     {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=4) as r:
            return json.load(r).get("result")
    except Exception as e:
        print("telegram failed:", method, type(e).__name__, getattr(e, "code", ""))
        return None


# Spoken in Hindi by Amazon Polly, for parents and grandparents who don't read English.
VOICE = {
    "door": "ध्यान दीजिए। घर में कोई आया है, और परिवार का कोई फ़ोन घर पर नहीं है। क्या यह आप में से कोई है? हाँ या नहीं दबाइए।",
    "movement": "ध्यान दीजिए। घर में हलचल है। क्या यह आप में से कोई है? हाँ या नहीं दबाइए।",
    "alarm": "घर पर अलार्म बज रहा है। घर के अंदर मत जाइए। कुछ गड़बड़ लगे तो एक एक दो पर फ़ोन कीजिए।",
    "neighbour": "नमस्ते। आपके पड़ोसी के खाली घर में हलचल हुई है। कृपया बाहर से देख लीजिए। अंदर मत जाइए। कुछ गड़बड़ लगे तो एक एक दो पर फ़ोन कीजिए।",
}


def speak(what, chats):
    """A voice message after the text. Only an extra: if it fails, the text has already arrived."""
    if not chats:
        return
    try:
        polly = boto3.client("polly", config=Config(connect_timeout=2, read_timeout=5, retries={"max_attempts": 1}))
        sound = polly.synthesize_speech(Engine="neural", VoiceId="Kajal", LanguageCode="hi-IN", OutputFormat="mp3", Text=VOICE[what])["AudioStream"].read()
    except Exception as e:
        return print("voice failed:", type(e).__name__)
    for c in chats:
        tg_voice(c, sound)


def tg_voice(chat, sound):
    edge = "khaali-ghar-voice"
    body = (f'--{edge}\r\nContent-Disposition: form-data; name="chat_id"\r\n\r\n{chat}\r\n--{edge}\r\nContent-Disposition: form-data; '
            f'name="voice"; filename="alert.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n').encode() + sound + f"\r\n--{edge}--\r\n".encode()
    try:
        req = urllib.request.Request(f"https://api.telegram.org/bot{telegram()['token']}/sendVoice", body, {"Content-Type": f"multipart/form-data; boundary={edge}"})
        urllib.request.urlopen(req, timeout=5).close()
    except Exception as e:
        print("telegram failed: sendVoice", type(e).__name__, getattr(e, "code", ""))


def family_chats():
    return (telegram() or {}).get("family", [])


def tell_family(text, alert_id=None):
    buttons = {"reply_markup": {"inline_keyboard": [[{"text": "YES, it's us", "callback_data": f"a:{alert_id}:yes"},
                                                     {"text": "NO", "callback_data": f"a:{alert_id}:no"}]]}} if alert_id else {}
    return sum(bool(tg_call("sendMessage", chat_id=c, text=text, **buttons)) for c in family_chats())


def tell_neighbour(text):
    c = (telegram() or {}).get("neighbour")
    return bool(c and tg_call("sendMessage", chat_id=c, text=text))


# ---- 1. messages from Board B ----
MESSAGES = {"armed": "Guard is ON.", "disarmed": "Guard is OFF. Family is home.", "online": "Home device is back online.",
            "new_device": "A device we don't know joined the home WiFi. It may be a guest. No alarm."}


def on_event(e, _ctx=None):
    kind, at = e.get("kind"), int(e.get("at") or now_ms())
    if kind not in KINDS:
        return print("unknown event", str(kind)[:40])
    if kind == "offline":                        # the "last will": sent by AWS when Board B disappears
        time.sleep(10)
        if is_live(get("LIVE")):
            return print("back already, not offline")
        if save_event("offline", "Home device is offline. Maybe a power cut", at):
            tell_family("Home device is offline. Maybe a power cut, or the WiFi is down.")
        return None
    text = str(e.get("text") or kind)[:200]
    if kind == "online":
        last = table().query(KeyConditionExpression=Key("pk").eq(DEVICE) & Key("sk").eq("ONLINE"))["Items"]
        was_off = not last or now_ms() - int(last[0]["at"]) > 60000
        table().put_item(Item={"pk": DEVICE, "sk": "ONLINE", "at": at})
        if not was_off:
            return None
    if not save_event(kind, text, at - max(0, int(late_by(e, at) * 1000)), e.get("id"), alertId=e.get("alertId"), why=e.get("why"), family=e.get("family")):
        return None
    late = late_by(e, at)                        # saved by Board B while the internet was down
    if late > 30 and kind in ("alert_sent", "alarm"):
        if kind == "alarm":
            tell_family(f"While the internet at home was down, the alarm sounded at {e['ts'][11:16]}. Please check your home.")
    elif kind == "alert_sent":
        start_question(e, text, at)
    elif kind == "family_home":
        a = get("ALERT")                         # Board B has closed the question by itself
        if a and a["status"] == "waiting" and set_alert(a["id"], "family", only_if="waiting", by="a family phone"):
            finish_wait(a, "stopped", "a family phone")
            tell_family("A family phone just came home, so the question is closed. No alarm.")
    elif kind in MESSAGES:
        tell_family(MESSAGES[kind])
    return None


def late_by(e, at):
    """Seconds between the moment it happened, by Board B's clock, and its arrival here."""
    try:
        return at / 1000 - datetime.fromisoformat(e["ts"]).timestamp()
    except (KeyError, ValueError, TypeError):
        return 0


def start_question(e, text, at):
    wait = max(20, min(300, int(e.get("wait") or 120)))
    alert = {"id": e.get("alertId") or f"a{at}", "text": text, "why": e.get("why") or "movement", "waitSeconds": wait}
    table().put_item(Item={"pk": DEVICE, "sk": "ALERT", **alert, "status": "waiting", "at": at,
                           "startedAt": iso(at), "deadline": iso(at + wait * 1000)})
    sfn = boto3.client("stepfunctions")
    try:
        sfn.start_execution(stateMachineArn=os.environ["FLOW"], name=alert["id"], input=json.dumps({"alert": alert}))
    except sfn.exceptions.ExecutionAlreadyExists:
        pass


# ---- 2. the steps of the question ----
def step(e, _ctx=None):
    alert, do = e["alert"], e["do"]
    aid = alert["id"]
    if do == "ask":
        if not set_alert(aid, "waiting", only_if="waiting", token=e["token"]):
            finish_wait({"token": e["token"]}, "stopped", "")      # closed before we could ask
            return None
        wait = alert["waitSeconds"]
        end = "" if alert["why"] == "check" else f"\nNo reply in {wait} seconds means NO."
        tell_family(alert["text"] + end, aid)
        if alert["why"] != "check":
            speak("door" if alert["why"] == "door" else "movement", family_chats())
    elif do == "family":
        set_alert(aid, "family")
        tell_family(f"OK, {e.get('by') or 'family'} said it's one of you. No alarm. We won't ask again for 30 minutes. To guard again now, send /off and then /on.")
    elif do == "check":
        a, live = get("ALERT"), get("LIVE")
        if a and a["id"] == aid and a["status"] not in ("waiting", "answered"):
            return {"result": "calm"}
        if not is_live(live):
            return {"result": "offline"}        # Board B vanished while we were asking: suspicious
        return {"result": "alarm" if live.get("alert") == "alarm" else "calm"}
    elif do == "calm":
        if set_alert(aid, "cancelled", only_if="waiting") and alert["why"] != "check":
            tell_family("Nobody replied, but the movement has stopped. No alarm. Please check when you can.")
    elif do == "alarm":
        set_alert(aid, "alarm")
    elif do == "neighbour":
        set_alert(aid, "alarm")
        off = not is_live(get("LIVE"))
        what = "the device there suddenly went offline after movement" if off else "movement was detected"
        home = (telegram() or {}).get("home") or "Your neighbour"
        told = tell_neighbour(f"{home}'s home is empty and {what}. Please check from OUTSIDE. Don't go in. If anything looks wrong, call 112.")
        if told:
            save_event("neighbour_told", "Neighbour was told: check from outside, don't go in", alertId=aid)
        tell_family(("The home device went offline after movement. " if off else "Alarm is ON at home. ")
                    + ("Your neighbour has been told." if told else "We could NOT reach your neighbour. Please call someone nearby."), aid if not off else None)
        speak("neighbour", [c for c in [(telegram() or {}).get("neighbour")] if c])
        if not off:
            speak("alarm", family_chats())
    return None


# ---- 3. the app and Telegram ----
def reply(code, body):
    def plain(o):
        if isinstance(o, Decimal):
            return int(o) if o == o.to_integral_value() else float(o)
        raise TypeError
    return {"statusCode": code, "headers": {"content-type": "application/json", "cache-control": "no-store"}, "body": json.dumps(body, default=plain)}


def pick(item, *keys):
    return {k: item[k] for k in keys if k in item}


def public_alert(a):
    """The open question, or how the last one ended if it was in the last 10 minutes."""
    if not a:
        return None
    status = "waiting" if a["status"] == "answered" else a["status"]
    if status != "waiting" and now_ms() - int(a["at"]) > 10 * 60000:
        return None
    return {**pick(a, "id", "startedAt", "deadline", "text", "by"), "status": status}


def state():
    live, fam = get("LIVE"), get("FAMILY")
    if live:
        live = {**pick(live, "deviceId", "ts", "armed", "mode", "setMode", "state", "like", "phone", "level", "learning", "links", "distanceCm", "doorway", "alert", "familyHome"),
                "online": is_live(live)}
    t = telegram() or {}
    return {"live": live, "alert": public_alert(get("ALERT")), "people": (fam or {}).get("people", []),
            "devices": pick(fam or {}, "devices", "unknown"),
            "neighbour": bool(t.get("neighbour")), "telegram": bool(t)}


# ---- the family's drawing of the room (see app/src/components/room3d/layout.ts). Only for the picture in the app ----
THINGS = {"door", "A", "B", "R", "bed", "desk", "chair", "sofa", "wardrobe", "tv", "window", "ac", "clock"}


def clean_layout(b):
    """The layout with only the fields we know, or None if something in it is wrong."""
    def number(v, low, high):
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not low <= v <= high:
            raise ValueError
        return round(v, 3)
    try:
        items = [{"kind": i["kind"], "x": number(i["x"], -3, 3), "z": number(i["z"], -3, 3), "turn": int(number(i["turn"], 0, 3))} for i in b["items"]]
        kinds = [i["kind"] for i in items]
        if len(items) > 30 or not set(kinds) <= THINGS or any(kinds.count(k) != 1 for k in ("door", "A", "B", "R")):
            return None
        if b["wall"] not in ("orange", "cream", "blue", "green", "pink", "white"):
            return None
        return {"w": number(b["w"], 2, 6), "d": number(b["d"], 2, 6), "wall": b["wall"], "items": items}
    except (KeyError, TypeError, ValueError):
        return None


def do_command(c):
    """Only these commands can reach Board B."""
    if c.get("mode") in ("auto", "away", "home", "night"):
        command("mode", mode=c["mode"])
    elif isinstance(c.get("pause"), int) and 1 <= c["pause"] <= 600:
        command("pause", minutes=c["pause"])
    elif c.get("simulate") is True:
        command("simulate")
    elif c.get("ours") is True:
        command("ours")
    elif c.get("learn") is True:
        command("learn")
    else:
        return False
    a = get("ALERT")
    if a and a["status"] == "waiting" and ("mode" in c or "pause" in c) and set_alert(a["id"], "cancelled", only_if="waiting"):
        finish_wait(a, "stopped", "")
    return True


def api(e, _ctx=None):
    route = e["routeKey"]
    if route == "POST /telegram":
        return on_telegram(e)
    if route == "GET /state":
        return reply(200, state())
    if route == "GET /events":
        rows = all_events()
        rows.sort(key=lambda r: int(r["at"]), reverse=True)
        return reply(200, [pick(r, "id", "ts", "kind", "text", "alertId") for r in rows[:100]])
    if route == "GET /layout":
        saved = get("LAYOUT")
        return reply(200, json.loads(saved["room"]) if saved else None)
    if route == "GET /report/{id}":
        r = report(e["pathParameters"]["id"])
        return reply(200, r) if r else reply(404, {"error": "no such alert"})
    try:
        body = json.loads(e.get("body") or "{}")
        assert isinstance(body, dict)
    except (ValueError, AssertionError):
        return reply(400, {"error": "bad request"})
    if route == "POST /answer" and body.get("answer") in ("yes", "no"):
        ok = answer(str(body.get("id")), body["answer"] == "yes", "Someone in the app")
        return reply(200 if ok else 409, {"ok": ok})
    if route == "POST /layout":
        room = clean_layout(body)
        if room:
            table().put_item(Item={"pk": DEVICE, "sk": "LAYOUT", "at": now_ms(), "room": json.dumps(room)})
            return reply(200, {"ok": True})
    if route == "POST /command" and do_command(body):
        return reply(200, {"ok": True})
    return reply(400, {"error": "bad request"})


def on_telegram(e):
    t = telegram()
    secret = (e.get("headers") or {}).get("x-telegram-bot-api-secret-token", "")
    if not t or not hmac.compare_digest(secret, t["secret"]):
        return reply(403, {})
    u = json.loads(e.get("body") or "{}")
    q, m = u.get("callback_query"), u.get("message")
    if q:
        chat = q.get("message", {}).get("chat", {}).get("id")
        part = (q.get("data") or "").split(":")
        ok = False
        if chat in t["family"] and len(part) == 3 and part[0] == "a" and part[2] in ("yes", "no"):
            ok = answer(part[1], part[2] == "yes", q.get("from", {}).get("first_name") or "Family")
            tg_call("editMessageReplyMarkup", chat_id=chat, message_id=q["message"]["message_id"], reply_markup={"inline_keyboard": []})
        tg_call("answerCallbackQuery", callback_query_id=q["id"], text="Got it" if ok else "This alert is already closed.")
    elif m and m.get("chat", {}).get("id") in t["family"]:
        tg_call("sendMessage", chat_id=m["chat"]["id"], text=telegram_command((m.get("text") or "").split()))
    return reply(200, {})                     # always 200, or Telegram sends it again


def telegram_command(words):
    cmd = words[0].split("@")[0].lower() if words else ""
    if cmd == "/status":
        l = get("LIVE")
        if not is_live(l):
            return "Home device is offline."
        what = {"quiet": "All quiet", "checking": "Checking movement", "movement": "Movement at home"}[l["state"]]
        guard = {"home": "off", "away": "on", "night": "on for the night, it watches the door"}.get(l["mode"], l["mode"])
        return f"{what}. Guard is {guard}."
    if cmd == "/on":
        do_command({"mode": "away"})
        return "Guard is turning ON. It starts in about a minute, so please leave the room."
    if cmd == "/off":
        do_command({"mode": "home"})
        return "Guard is OFF until you turn it on again. Use /auto to let it work by itself."
    if cmd == "/auto":
        do_command({"mode": "auto"})
        return "Automatic: the guard turns on when all family phones leave."
    if cmd == "/expecting":
        n = int(words[1]) if len(words) > 1 and words[1].isdigit() else 60
        return f"OK, no questions for {n} minutes." if do_command({"pause": n}) else "Use 1 to 600 minutes, like /expecting 60"
    return "Commands: /status /on /off /auto /expecting 60"
