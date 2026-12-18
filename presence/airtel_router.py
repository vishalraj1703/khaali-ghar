"""Reads the list of connected devices from our Airtel fibre router (model AOT-4221SR).

It does what the router's own web page does: log in at /api/usersession/, then read /api/lans/1/hosts/.
Only the Python standard library is used, so there is nothing to install.
"""
import http.cookiejar
import json
import ssl
import urllib.error
import urllib.request


class RouterError(Exception):
    """A problem the user must fix, like a wrong password. Retrying will not help."""


class AirtelRouter:
    def __init__(self, address, user, password):
        self.base = f"https://{address}"
        self.user = user
        self.password = password
        self.csrf = None
        # The router has a self-signed certificate, which cannot be verified.
        # We only ever talk to this one address on the home network.
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        # The router only offers older ciphers that newer Python leaves out, so add them back.
        ctx.set_ciphers("DEFAULT:AES256-GCM-SHA384:AES128-GCM-SHA256")
        self.web = urllib.request.build_opener(
            urllib.request.HTTPSHandler(context=ctx),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
        )

    def _call(self, method, path, body=None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, method=method)
        req.add_header("Content-Type", "application/json")
        if self.csrf:
            req.add_header("csrf", self.csrf)
        with self.web.open(req, timeout=10) as r:
            text = r.read().decode("utf-8", "replace")
        return json.loads(text) if text.strip() else None

    def login(self):
        try:
            session = self._call("PUT", "/api/usersession/",
                                 {"login": self.user, "password": self.password, "logout": False})
        except urllib.error.HTTPError as e:
            if e.code == 401:
                raise RouterError("Router login failed: wrong user name or password.") from None
            if e.code == 403:
                wait = _json_field(e, "wait")
                raise RouterError(f"Router locked after wrong passwords. Try again in {wait} seconds.") from None
            raise
        token = (session or {}).get("sessionToken")
        if not token:
            raise RouterError("Router login gave no session. This router may work differently.")
        info = self._call("GET", f"/api/usersession/sessions/{token}") or {}
        self.csrf = info.get("csrfToken")

    def hosts(self):
        """Every device in the router's list, as the router gives it."""
        if self.csrf is None:
            self.login()
        try:
            return self._call("GET", "/api/lans/1/hosts/") or []
        except urllib.error.HTTPError as e:
            if e.code != 401:
                raise
            self.login()  # the session ran out
            return self._call("GET", "/api/lans/1/hosts/") or []


def connected(hosts):
    """Turn the router's list into simple devices. The router's own status page counts a device as
    connected when it is attached to a WiFi network or a cable port, so we do the same."""
    out = []
    for h in hosts:
        attached = str(h.get("attachedTo", ""))
        if "/wifiradios/" in attached:
            link = "wifi"
        elif "/ethernet" in attached:
            link = "cable"
        else:
            continue
        if h.get("MAC"):
            out.append({"mac": h["MAC"], "name": h.get("hostName") or "", "ip": h.get("ip") or "", "link": link})
    return out


def _json_field(err, key):
    try:
        return json.loads(err.read().decode()).get(key, "some")
    except Exception:
        return "some"
